use crate::archive::Zip;
use crate::base::*;
use crate::profiles::state;
use crate::rx;
use crate::view::game_jars;
use serde_json::{json, Value};
use std::net::IpAddr;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use windows::core::HSTRING;
use windows::Win32::NetworkManagement::Dns::{DnsFree, DnsFreeRecordList, DnsQuery_W, DNS_QUERY_STANDARD, DNS_RECORDW, DNS_TYPE_SRV};

pub fn parse_address(value: &str) -> Res<(String, u16, String)> {
    let input = value.trim();
    let (mut host, port) = if input.starts_with('[') {
        let m = rx!(r"(?i)^\[([0-9a-f:]+)\](?::(\d+))?$").captures(input).filter(|m| matches!(m[1].parse::<IpAddr>(), Ok(IpAddr::V6(_)))).ok_or_else(|| Fail::new("Адрес должен быть вида домен:порт или [IPv6]:порт"))?;
        (m[1].to_string(), m.get(2).map(|x| x.as_str().to_string()).unwrap_or_else(|| "25565".into()))
    } else {
        match input.rsplit_once(':') {
            Some((host, _)) if host.contains(':') => return fail("IPv6-адрес укажите в квадратных скобках"),
            Some((host, port)) => (host.to_string(), port.to_string()),
            None => (input.to_string(), "25565".into()),
        }
    };
    let shown = host.to_lowercase();
    if !host.is_ascii() {
        host = url::Url::parse(&format!("http://{host}/")).ok().and_then(|u| u.host_str().map(String::from)).unwrap_or_default();
    }
    let valid = host.parse::<IpAddr>().is_ok() || (host.len() <= 253 && host.split('.').all(|p| rx!(r"(?i)^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$").is_match(p)));
    match port.parse::<u16>() {
        Ok(port) if port > 0 && valid => Ok((host, port, shown)),
        _ => fail("Проверьте адрес сервера и порт от 1 до 65535"),
    }
}

pub fn format_address(host: &str, port: u16) -> String {
    if host.contains(':') {
        format!("[{host}]:{port}")
    } else {
        format!("{host}:{port}")
    }
}

const PROTOCOLS: &str = "1.7.2-1.7.5=4,1.7.6-1.7.10=5,1.8-1.8.9=47,1.9=107,1.9.1=108,1.9.2=109,1.9.3-1.9.4=110,1.10-1.10.2=210,1.11=315,1.11.1-1.11.2=316,1.12=335,1.12.1=338,1.12.2=340,1.13=393,1.13.1=401,1.13.2=404,1.14=477,1.14.1=480,1.14.2=485,1.14.3=490,1.14.4=498,1.15=573,1.15.1=575,1.15.2=578,1.16=735,1.16.1=736,1.16.2=751,1.16.3=753,1.16.4-1.16.5=754,1.17=755,1.17.1=756,1.18-1.18.1=757,1.18.2=758,1.19=759,1.19.1-1.19.2=760,1.19.3=761,1.19.4=762,1.20-1.20.1=763,1.20.2=764,1.20.3-1.20.4=765,1.20.5-1.20.6=766,1.21-1.21.1=767,1.21.2-1.21.3=768,1.21.4=769,1.21.5=770";

pub fn protocol_of(mc: &str) -> i64 {
    let parts = |v: &str| -> Option<(i64, i64, i64)> {
        let mut all = v.split('.').map(|n| n.parse::<i64>().ok());
        let out = (all.next()??, all.next()??, all.next().unwrap_or(Some(0))?);
        all.next().is_none().then_some(out)
    };
    let Some(mine) = parts(mc) else { return 0 };
    PROTOCOLS
        .split(',')
        .filter_map(|row| row.split_once('='))
        .find(|(range, _)| {
            let (from, to) = range.split_once('-').unwrap_or((range, range));
            parts(from) <= Some(mine) && Some(mine) <= parts(to)
        })
        .and_then(|(_, n)| n.parse().ok())
        .unwrap_or(0)
}

fn protocol_for(p: &Profile) -> i64 {
    let known = protocol_of(&p.mc);
    if known > 0 {
        return known;
    }
    game_jars(p).iter().filter_map(|f| Zip::open(f).ok()?.read("version.json", 1 << 20)).filter_map(|b| serde_json::from_slice::<Value>(&b).ok()).map(|v| v.i("protocol_version")).find(|n| *n > 0).unwrap_or(0)
}

fn varint(mut n: u32) -> Vec<u8> {
    let mut out = Vec::new();
    loop {
        let mut b = (n & 127) as u8;
        n >>= 7;
        if n > 0 {
            b |= 128;
        }
        out.push(b);
        if n == 0 {
            return out;
        }
    }
}

fn packet(parts: &[&[u8]]) -> Vec<u8> {
    let body: Vec<u8> = parts.concat();
    [varint(body.len() as u32), body].concat()
}

fn read_varint(data: &[u8], at: &mut usize) -> Option<usize> {
    let (mut value, mut shift) = (0usize, 0);
    loop {
        let b = *data.get(*at)?;
        *at += 1;
        value |= ((b & 127) as usize) << shift;
        shift += 7;
        if b & 128 == 0 || shift >= 35 {
            return Some(value);
        }
    }
}

fn flat(node: &Value) -> String {
    match node {
        Value::String(s) => s.clone(),
        Value::Array(list) => list.iter().map(flat).collect(),
        Value::Object(_) => node.s("text") + &flat(&node["extra"]),
        _ => String::new(),
    }
}

async fn ping_once(host: &str, port: u16, protocol: i64) -> Res<Value> {
    let silent = || Fail::new("Сервер не отвечает");
    let started = now();
    let mut socket = tokio::time::timeout(Duration::from_secs(5), TcpStream::connect((host, port))).await.map_err(|_| silent())?.map_err(|_| silent())?;
    let name = host.as_bytes();
    let hello = [packet(&[&varint(0), &varint(protocol as u32), &varint(name.len() as u32), name, &port.to_be_bytes(), &varint(1)]), packet(&[&varint(0)])].concat();
    socket.write_all(&hello).await.map_err(|_| silent())?;
    let (mut data, mut chunk) = (Vec::new(), vec![0u8; 16384]);
    let body = loop {
        let got = tokio::time::timeout(Duration::from_secs(5), socket.read(&mut chunk)).await.map_err(|_| silent())?.map_err(|_| silent())?;
        if got == 0 {
            return Err(silent());
        }
        data.extend_from_slice(&chunk[..got]);
        if data.len() > 600_000 {
            return fail("Сервер прислал слишком большой ответ");
        }
        let mut at = 0;
        let Some(size) = read_varint(&data, &mut at) else { continue };
        if data.len() < at + size {
            continue;
        }
        read_varint(&data, &mut at);
        let length = read_varint(&data, &mut at).unwrap_or(0);
        break data.get(at..at + length).unwrap_or(&[]).to_vec();
    };
    let ping = now() - started;
    let info: Value = serde_json::from_slice(&body).map_err(|_| Fail::new("Сервер ответил непонятно"))?;
    let plain = |text: &str| rx!(r"§.").replace_all(text, "").trim().to_string();
    let icon = info.s("favicon");
    let fits = icon.len() < 60100 && rx!(r"^data:image/png;base64,[A-Za-z0-9+/=\s]+$").is_match(&icon);
    Ok(json!({ "online": true, "ping": ping, "players": info["players"].i("online"), "max": info["players"].i("max"), "version": cut(&plain(&info["version"].s("name")), 40), "protocol": info["version"].i("protocol"), "motd": cut(&plain(&flat(&info["description"])), 160), "icon": if fits { icon } else { String::new() } }))
}

fn service(host: &str) -> Option<(String, u16)> {
    unsafe {
        let mut found: *mut DNS_RECORDW = std::ptr::null_mut();
        let status = DnsQuery_W(&HSTRING::from(format!("_minecraft._tcp.{host}")), DNS_TYPE_SRV, DNS_QUERY_STANDARD, None, &mut found as *mut _ as *mut _, None);
        if status.0 != 0 || found.is_null() {
            return None;
        }
        let (mut at, mut out) = (found, None);
        while !at.is_null() {
            if (*at).wType == DNS_TYPE_SRV.0 {
                let srv = (*at).Data.SRV;
                out = srv.pNameTarget.to_string().ok().map(|name| (name, srv.wPort));
                break;
            }
            at = (*at).pNext;
        }
        DnsFree(Some(found as *const _), DnsFreeRecordList);
        out
    }
}

fn list() -> Vec<Value> {
    with(|c| c.get("servers")).as_array().cloned().unwrap_or_default()
}

fn keep(list: Vec<Value>) -> Value {
    edit(|c| c.set("servers", Value::Array(list)));
    save();
    state()
}

fn server_of(arg: &Value, id: &str) -> Res<(String, String)> {
    let (host, port, shown) = parse_address(&arg.s("address"))?;
    let _ = host;
    let full = if port == 25565 { shown.clone() } else { format_address(&shown, port) };
    if list().iter().any(|s| s["id"] != id && s.s("address").eq_ignore_ascii_case(&full)) {
        return fail("Этот сервер уже есть в списке");
    }
    let name = cut(arg.s("name").trim(), 40);
    Ok((if name.is_empty() { shown } else { name }, full))
}

pub fn add(arg: &Value) -> Res<Value> {
    let (name, address) = server_of(arg, "")?;
    let mut all = list();
    if all.len() >= 40 {
        return fail("Можно сохранить не больше 40 серверов");
    }
    all.push(json!({ "id": random_hex(5), "name": name, "address": address }));
    Ok(keep(all))
}

pub fn change(arg: &Value) -> Res<Value> {
    let id = arg.s("id");
    let mut all = list();
    let at = all.iter().position(|s| s["id"] == id.as_str()).ok_or_else(|| Fail::new("Сервер не найден"))?;
    let (name, address) = server_of(arg, &id)?;
    all[at]["name"] = json!(name);
    all[at]["address"] = json!(address);
    Ok(keep(all))
}

pub fn delete(id: &str) -> Value {
    keep(list().into_iter().filter(|s| s["id"] != id).collect())
}

pub async fn ping(arg: &Value) -> Res<Value> {
    let (id, pid) = if arg.is_string() { (text_of(arg), String::new()) } else { (arg.s("id"), arg.s("pid")) };
    let protocol = match prof(&pid) {
        Some(p) => blocking(move || Ok(protocol_for(&p))).await?,
        None => 0,
    };
    let server = list().into_iter().find(|s| s["id"] == id.as_str()).ok_or_else(|| Fail::new("Сервер не найден"))?;
    let address = server.s("address");
    let (mut host, mut port, _) = parse_address(&address)?;
    if !rx!(r":\d+$").is_match(&address) && host.parse::<IpAddr>().is_err() {
        let name = host.clone();
        if let Ok(Some(found)) = blocking(move || Ok(service(&name))).await {
            (host, port) = found;
        }
    }
    let done = tokio::time::timeout(Duration::from_secs(12), ping_once(&host, port, if protocol > 0 { protocol } else { 767 })).await.unwrap_or_else(|_| fail("Сервер не отвечает"));
    Ok(match done {
        Ok(mut found) => {
            let said = found.i("protocol");
            found["fits"] = if protocol > 0 && said > 0 { json!(said == protocol) } else { Value::Null };
            found
        }
        Err(error) => json!({ "online": false, "error": error.text }),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn addresses() {
        assert_eq!(parse_address("mc.example.com").unwrap().1, 25565);
        assert_eq!(parse_address("майнкрафт.рф:25570").unwrap(), ("xn--80aa0aehiwrr.xn--p1ai".into(), 25570, "майнкрафт.рф".into()));
        assert_eq!(parse_address("[::1]:5").unwrap().0, "::1");
        for bad in ["::1", "a b", "host:0", "host:70000", "-a.com", ""] {
            assert!(parse_address(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn protocols() {
        assert_eq!((protocol_of("1.8.9"), protocol_of("1.21.1"), protocol_of("1.7.10"), protocol_of("1.9")), (47, 767, 5, 107));
        assert_eq!((protocol_of("24w14a"), protocol_of("1.99")), (0, 0));
    }

    #[test]
    fn numbers_on_the_wire() {
        for n in [0u32, 1, 127, 128, 767, 2_097_151] {
            let mut at = 0;
            assert_eq!(read_varint(&varint(n), &mut at), Some(n as usize));
        }
    }
}
