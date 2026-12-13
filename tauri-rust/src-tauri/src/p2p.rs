use std::{
    io,
    net::{Ipv4Addr, SocketAddrV4, UdpSocket as StdUdpSocket},
    pin::Pin,
    str::FromStr,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc,
    },
    task::{Context, Poll},
    time::Instant,
};

use iroh::{endpoint::{presets, RecvStream, SendStream}, Endpoint, EndpointId};
use serde::Serialize;
use serde_json::{json, Value};
use socket2::{Domain, Protocol, Socket, Type};
use tauri::{AppHandle, Emitter, State};
use tokio::{
    io::{AsyncRead, AsyncWrite, AsyncWriteExt, ReadBuf},
    net::{TcpListener, TcpStream, UdpSocket},
    sync::{watch, Mutex},
};
use tokio_util::sync::CancellationToken;

const ALPN: &[u8] = b"osylauncher/minecraft-tcp/1";
const MINECRAFT_MULTICAST: Ipv4Addr = Ipv4Addr::new(224, 0, 2, 60);
const MINECRAFT_MULTICAST_PORT: u16 = 4445;
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct P2pStatus {
    pub active: bool,
    pub mode: Option<String>,
    pub status: String,
    pub node_id: Option<String>,
    pub endpoint_addr: Option<Value>,
    pub lan_port: Option<u16>,
    pub local_port: Option<u16>,
    pub peer_node_id: Option<String>,
    pub active_connections: usize,
    pub last_ping_ms: Option<u64>,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostTunnelInfo {
    pub node_id: String,
    pub endpoint_addr: Value,
    pub addresses: Vec<Value>,
    pub lan_port: Option<u16>,
}

#[derive(Default)]
struct Control {
    endpoint: Option<Endpoint>,
    host_cancel: Option<CancellationToken>,
    guest_cancel: Option<CancellationToken>,
    lan_port_tx: Option<watch::Sender<Option<u16>>>,
    host_auth: Option<HostAuth>,
    status: P2pStatus,
}

#[derive(Clone)]
struct HostAuth {
    supabase_url: String,
    anon_key: String,
    user_id: String,
    http: reqwest::Client,
}

#[derive(Clone, Default)]
pub struct P2pState {
    control: Arc<Mutex<Control>>,
}

/// A single bidirectional adapter lets `copy_bidirectional` proxy a TCP
/// socket and iroh's separate QUIC receive/send streams without buffering the
/// complete Minecraft session in memory.
struct IrohBiStream {
    recv: RecvStream,
    send: SendStream,
}

impl AsyncRead for IrohBiStream {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buffer: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        Pin::new(&mut self.recv)
            .poll_read(cx, buffer)
            .map_err(|error| io::Error::new(io::ErrorKind::ConnectionReset, error.to_string()))
    }
}

impl AsyncWrite for IrohBiStream {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buffer: &[u8],
    ) -> Poll<io::Result<usize>> {
        Pin::new(&mut self.send)
            .poll_write(cx, buffer)
            .map_err(|error| io::Error::new(io::ErrorKind::ConnectionReset, error.to_string()))
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.send)
            .poll_flush(cx)
            .map_err(|error| io::Error::new(io::ErrorKind::ConnectionReset, error.to_string()))
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Poll::Ready(
            self.send
                .finish()
                .map_err(|error| io::Error::new(io::ErrorKind::ConnectionReset, error.to_string())),
        )
    }
}

fn emit_status(app: &AppHandle, status: &P2pStatus) {
    let _ = app.emit("p2p:status", status);
}

async fn make_endpoint(control: &Arc<Mutex<Control>>) -> Result<Endpoint, String> {
    let mut state = control.lock().await;
    if let Some(endpoint) = &state.endpoint {
        if !endpoint.is_closed() {
            return Ok(endpoint.clone());
        }
    }
    let endpoint = Endpoint::builder(presets::N0)
        .alpns(vec![ALPN.to_vec()])
        .bind()
        .await
        .map_err(|error| format!("Не удалось запустить iroh endpoint: {error}"))?;
    state.endpoint = Some(endpoint.clone());
    Ok(endpoint)
}

fn host_info(endpoint: &Endpoint, lan_port: Option<u16>) -> Result<HostTunnelInfo, String> {
    let addr = endpoint.addr();
    let endpoint_addr = serde_json::to_value(&addr)
        .map_err(|error| format!("Не удалось сериализовать адрес iroh: {error}"))?;
    let addresses = addr
        .addrs
        .iter()
        .map(serde_json::to_value)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("Не удалось сериализовать адреса iroh: {error}"))?;
    Ok(HostTunnelInfo {
        node_id: endpoint.id().to_string(),
        endpoint_addr,
        addresses,
        lan_port,
    })
}

fn validate_auth_config(supabase_url: &str, anon_key: &str, access_token: &str) -> Result<(String, String, String), String> {
    let url = supabase_url.trim().trim_end_matches('/').to_string();
    let parsed = reqwest::Url::parse(&url).map_err(|_| "Некорректный URL сервера аккаунтов".to_string())?;
    if parsed.scheme() != "https" && !(parsed.scheme() == "http" && matches!(parsed.host_str(), Some("localhost" | "127.0.0.1"))) {
        return Err("Сервер аккаунтов должен использовать HTTPS".into());
    }
    let anon_key = anon_key.trim().to_string();
    if anon_key.is_empty() || anon_key.len() > 4096 || anon_key.starts_with("sb_secret_") {
        return Err("Нужен публичный anon/publishable key сервера аккаунтов".into());
    }
    if access_token.trim().is_empty() || access_token.len() > 8192 {
        return Err("Сессия аккаунта отсутствует или просрочена".into());
    }
    Ok((url, anon_key, access_token.to_string()))
}

async fn verify_account(http: &reqwest::Client, url: &str, anon_key: &str, access_token: &str) -> Result<String, String> {
    let response = http.get(format!("{url}/auth/v1/user"))
        .header("apikey", anon_key)
        .bearer_auth(access_token)
        .send().await.map_err(|error| format!("Не удалось проверить сессию сервера аккаунтов: {error}"))?;
    if !response.status().is_success() { return Err("Сессия сервера аккаунтов недействительна. Переподключите аккаунт друзей.".into()); }
    let body = response.text().await.map_err(|error| format!("Не удалось прочитать ответ сервера аккаунтов: {error}"))?;
    let user: Value = serde_json::from_str(&body).map_err(|error| format!("Некорректный ответ сервера аккаунтов: {error}"))?;
    let id = user.get("id").and_then(Value::as_str).unwrap_or_default();
    if id.len() != 36 || !id.bytes().all(|byte| byte.is_ascii_hexdigit() || byte == b'-') {
        return Err("Сервер аккаунтов вернул некорректный ID пользователя".into());
    }
    Ok(id.to_ascii_lowercase())
}

async fn verify_friend(http: &reqwest::Client, auth: &HostAuth, guest_id: &str, guest_token: &str) -> Result<(), String> {
    if guest_id == auth.user_id { return Err("Нельзя подключиться к собственному миру через список друзей".into()); }
    let filter = format!("(and(user_a.eq.{},user_b.eq.{guest_id}),and(user_a.eq.{guest_id},user_b.eq.{}))", auth.user_id, auth.user_id);
    let response = http.get(format!("{}/rest/v1/osy_friendships", auth.supabase_url))
        .header("apikey", &auth.anon_key)
        .bearer_auth(guest_token)
        .query(&[("select", "user_a,user_b"), ("or", filter.as_str())])
        .send().await.map_err(|error| format!("Не удалось проверить дружбу на сервере аккаунтов: {error}"))?;
    if !response.status().is_success() { return Err("Сервер аккаунтов не разрешил проверку списка друзей".into()); }
    let body = response.text().await.map_err(|error| format!("Не удалось прочитать ответ списка друзей: {error}"))?;
    let friendships: Vec<Value> = serde_json::from_str(&body).map_err(|error| format!("Некорректный ответ списка друзей: {error}"))?;
    if friendships.is_empty() { return Err("Вход отклонён: аккаунт не состоит в друзьях у хозяина мира".into()); }
    Ok(())
}

pub fn parse_lan_announcement(packet: &[u8]) -> Option<u16> {
    let text = String::from_utf8_lossy(packet);
    let start = text.find("[AD]")? + "[AD]".len();
    let end = text[start..].find("[/AD]")? + start;
    let port = text[start..end].trim().parse::<u16>().ok()?;
    (port != 0).then_some(port)
}

fn bind_multicast_listener() -> Result<UdpSocket, String> {
    // Minecraft itself may already have bound this multicast port. Reuse it
    // so the launcher can observe LAN announcements alongside the game.
    let socket = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))
        .map_err(|error| format!("Не удалось создать UDP multicast socket: {error}"))?;
    socket.set_reuse_address(true)
        .map_err(|error| format!("Не удалось разрешить совместное использование UDP multicast порта: {error}"))?;
    socket.bind(&SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, MINECRAFT_MULTICAST_PORT).into())
        .map_err(|error| format!("Не удалось слушать Minecraft LAN multicast на порту {MINECRAFT_MULTICAST_PORT}: {error}"))?;
    socket
        .join_multicast_v4(&MINECRAFT_MULTICAST, &Ipv4Addr::UNSPECIFIED)
        .map_err(|error| format!("Не удалось подключиться к группе Minecraft LAN {MINECRAFT_MULTICAST}: {error}"))?;
    socket
        .set_nonblocking(true)
        .map_err(|error| format!("Не удалось настроить UDP multicast listener: {error}"))?;
    let socket: StdUdpSocket = socket.into();
    UdpSocket::from_std(socket).map_err(|error| format!("Не удалось создать async UDP listener: {error}"))
}

async fn watch_lan_port(
    app: AppHandle,
    socket: UdpSocket,
    port_tx: watch::Sender<Option<u16>>,
    cancel: CancellationToken,
    control: Arc<Mutex<Control>>,
) {
    let mut packet = [0u8; 2048];
    loop {
        tokio::select! {
            _ = cancel.cancelled() => break,
            received = socket.recv_from(&mut packet) => {
                let Ok((size, _source)) = received else { continue; };
                let Some(port) = parse_lan_announcement(&packet[..size]) else { continue; };
                if port_tx.send(Some(port)).is_err() { break; }
                let mut state = control.lock().await;
                if state.status.active && state.status.mode.as_deref() == Some("host") {
                    state.status.lan_port = Some(port);
                    state.status.status = "hosting".into();
                    let _ = app.emit("p2p:lan-port", json!({"port":port}));
                    emit_status(&app, &state.status);
                }
                break;
            }
        }
    }
}

async fn wait_for_lan_port(
    receiver: &mut watch::Receiver<Option<u16>>,
    cancel: &CancellationToken,
) -> Option<u16> {
    loop {
        if let Some(port) = *receiver.borrow() {
            return Some(port);
        }
        tokio::select! {
            _ = cancel.cancelled() => return None,
            changed = receiver.changed() => if changed.is_err() { return None; },
        }
    }
}

async fn bridge_host_connection(
    app: AppHandle,
    connection: iroh::endpoint::Connection,
    auth: HostAuth,
    mut lan_port_rx: watch::Receiver<Option<u16>>,
    cancel: CancellationToken,
    control: Arc<Mutex<Control>>,
    connections: Arc<AtomicUsize>,
) -> Result<(), String> {
    let (send, mut recv) = tokio::select! {
        _ = cancel.cancelled() => return Ok(()),
        result = connection.accept_bi() => result.map_err(|error| format!("QUIC-поток не открылся: {error}"))?,
    };
    let mut token_length = [0u8; 4];
    tokio::select! {
        _ = cancel.cancelled() => return Ok(()),
        result = recv.read_exact(&mut token_length) => result.map_err(|error| format!("Не удалось прочитать авторизацию P2P: {error}"))?,
    };
    let token_length = u32::from_be_bytes(token_length) as usize;
    if !(1..=8192).contains(&token_length) { return Err("Некорректная длина токена аккаунта".into()); }
    let mut guest_token = vec![0u8; token_length];
    tokio::select! {
        _ = cancel.cancelled() => return Ok(()),
        result = recv.read_exact(&mut guest_token) => result.map_err(|error| format!("Не удалось прочитать токен аккаунта: {error}"))?,
    };
    let guest_token = String::from_utf8(guest_token).map_err(|_| "Токен аккаунта имеет неверную кодировку".to_string())?;
    let guest_id = verify_account(&auth.http, &auth.supabase_url, &auth.anon_key, &guest_token).await?;
    verify_friend(&auth.http, &auth, &guest_id, &guest_token).await?;
    let Some(port) = wait_for_lan_port(&mut lan_port_rx, &cancel).await else { return Ok(()); };
    let mut tcp = tokio::select! {
        _ = cancel.cancelled() => return Ok(()),
        result = TcpStream::connect((Ipv4Addr::LOCALHOST, port)) => result.map_err(|error| format!("Не удалось подключиться к миру Minecraft на 127.0.0.1:{port}: {error}"))?,
    };
    tcp.set_nodelay(true).ok();
    connections.fetch_add(1, Ordering::SeqCst);
    {
        let mut state = control.lock().await;
        state.status.active_connections = connections.load(Ordering::SeqCst);
        state.status.status = "connected".into();
        emit_status(&app, &state.status);
    }
    let mut quic = IrohBiStream { recv, send };
    let result = tokio::select! {
        _ = cancel.cancelled() => Ok(()),
        result = tokio::io::copy_bidirectional(&mut tcp, &mut quic) => result.map(|_| ()).map_err(|error| format!("Ошибка проксирования P2P-потока: {error}")),
    };
    let active = connections.fetch_sub(1, Ordering::SeqCst).saturating_sub(1);
    let mut state = control.lock().await;
    state.status.active_connections = active;
    state.status.status = if state.status.active { "hosting".into() } else { "idle".into() };
    emit_status(&app, &state.status);
    result
}

async fn host_accept_loop(
    app: AppHandle,
    endpoint: Endpoint,
    auth: HostAuth,
    lan_port_rx: watch::Receiver<Option<u16>>,
    cancel: CancellationToken,
    control: Arc<Mutex<Control>>,
) {
    let connections = Arc::new(AtomicUsize::new(0));
    loop {
        let incoming = tokio::select! {
            _ = cancel.cancelled() => break,
            incoming = endpoint.accept() => match incoming { Some(incoming) => incoming, None => break },
        };
        let connection = tokio::select! {
            _ = cancel.cancelled() => break,
            result = incoming => match result { Ok(connection) => connection, Err(error) => {
                let mut state = control.lock().await;
                state.status.error = Some(format!("Ошибка входящего iroh-соединения: {error}"));
                emit_status(&app, &state.status);
                continue;
            }},
        };
        let app = app.clone();
        let auth = auth.clone();
        let lan_port_rx = lan_port_rx.clone();
        let cancel = cancel.clone();
        let control = control.clone();
        let connections = connections.clone();
        tokio::spawn(async move {
            if let Err(error) = bridge_host_connection(app.clone(), connection, auth, lan_port_rx, cancel, control.clone(), connections).await {
                let mut state = control.lock().await;
                state.status.error = Some(error.clone());
                emit_status(&app, &state.status);
            }
        });
    }
}

#[tauri::command(rename_all = "camelCase")]
pub async fn start_host_tunnel(
    app: AppHandle,
    state: State<'_, P2pState>,
    lan_port: Option<u16>,
    supabase_url: String,
    supabase_anon_key: String,
    access_token: String,
) -> Result<HostTunnelInfo, String> {
    if lan_port == Some(0) { return Err("LAN-порт Minecraft должен быть от 1 до 65535".into()); }
    let (supabase_url, anon_key, access_token) = validate_auth_config(&supabase_url, &supabase_anon_key, &access_token)?;
    let http = reqwest::Client::new();
    let user_id = verify_account(&http, &supabase_url, &anon_key, &access_token).await?;
    let host_auth = HostAuth { supabase_url, anon_key, user_id, http };
    let multicast_socket = if lan_port.is_none() { Some(bind_multicast_listener()?) } else { None };
    let control = state.control.clone();
    let endpoint = make_endpoint(&control).await?;
    let cancel = CancellationToken::new();
    let (port_tx, port_rx) = watch::channel(lan_port);
    {
        let mut current = control.lock().await;
        if current.host_cancel.is_some() || current.guest_cancel.is_some() {
            return Err("P2P host-туннель уже запущен".into());
        }
        current.host_cancel = Some(cancel.clone());
        current.lan_port_tx = Some(port_tx.clone());
        current.host_auth = Some(host_auth.clone());
        current.status = P2pStatus {
            active: true,
            mode: Some("host".into()),
            status: if lan_port.is_some() { "hosting" } else { "waiting-for-lan" }.into(),
            node_id: Some(endpoint.id().to_string()),
            endpoint_addr: serde_json::to_value(endpoint.addr()).ok(),
            lan_port,
            ..P2pStatus::default()
        };
        emit_status(&app, &current.status);
    }
    if let Some(socket) = multicast_socket {
        tokio::spawn(watch_lan_port(app.clone(), socket, port_tx, cancel.clone(), control.clone()));
    }
    tokio::spawn(host_accept_loop(app.clone(), endpoint.clone(), host_auth, port_rx, cancel, control));
    host_info(&endpoint, lan_port)
}

async fn bridge_guest_connection(
    app: AppHandle,
    endpoint: Endpoint,
    remote_id: EndpointId,
    access_token: String,
    mut local: TcpStream,
    cancel: CancellationToken,
    control: Arc<Mutex<Control>>,
    connections: Arc<AtomicUsize>,
) -> Result<(), String> {
    local.set_nodelay(true).ok();
    let started = Instant::now();
    let connection = tokio::select! {
        _ = cancel.cancelled() => return Ok(()),
        result = endpoint.connect(remote_id, ALPN) => result.map_err(|error| format!("Не удалось подключиться к узлу друга: {error}"))?,
    };
    let (mut send, recv) = connection.open_bi().await.map_err(|error| format!("Не удалось открыть QUIC-поток: {error}"))?;
    let token_bytes = access_token.as_bytes();
    send.write_all(&(token_bytes.len() as u32).to_be_bytes()).await.map_err(|error| format!("Не удалось передать авторизацию P2P: {error}"))?;
    send.write_all(token_bytes).await.map_err(|error| format!("Не удалось передать токен аккаунта: {error}"))?;
    send.flush().await.map_err(|error| format!("Не удалось подтвердить токен P2P-доступа: {error}"))?;
    let elapsed = started.elapsed().as_millis() as u64;
    connections.fetch_add(1, Ordering::SeqCst);
    {
        let mut state = control.lock().await;
        state.status.active_connections = connections.load(Ordering::SeqCst);
        state.status.status = "connected".into();
        state.status.last_ping_ms = Some(elapsed);
        emit_status(&app, &state.status);
    }
    let mut quic = IrohBiStream { recv, send };
    let result = tokio::select! {
        _ = cancel.cancelled() => Ok(()),
        result = tokio::io::copy_bidirectional(&mut local, &mut quic) => result.map(|_| ()).map_err(|error| format!("Ошибка проксирования Minecraft TCP: {error}")),
    };
    let active = connections.fetch_sub(1, Ordering::SeqCst).saturating_sub(1);
    let mut state = control.lock().await;
    state.status.active_connections = active;
    state.status.status = if state.status.active { "listening".into() } else { "idle".into() };
    emit_status(&app, &state.status);
    result
}

async fn guest_accept_loop(
    app: AppHandle,
    endpoint: Endpoint,
    listener: TcpListener,
    remote_id: EndpointId,
    access_token: String,
    cancel: CancellationToken,
    control: Arc<Mutex<Control>>,
) {
    let connections = Arc::new(AtomicUsize::new(0));
    loop {
        let (local, _) = tokio::select! {
            _ = cancel.cancelled() => break,
            accepted = listener.accept() => match accepted { Ok(value) => value, Err(error) => {
                let mut state = control.lock().await;
                state.status.error = Some(format!("Локальный TCP listener завершился: {error}"));
                emit_status(&app, &state.status);
                break;
            }},
        };
        let app = app.clone();
        let endpoint = endpoint.clone();
        let remote_id = remote_id.clone();
        let access_token = access_token.clone();
        let cancel = cancel.clone();
        let control = control.clone();
        let connections = connections.clone();
        tokio::spawn(async move {
            if let Err(error) = bridge_guest_connection(app.clone(), endpoint, remote_id, access_token, local, cancel, control.clone(), connections).await {
                let mut state = control.lock().await;
                state.status.error = Some(error.clone());
                state.status.status = "listening".into();
                emit_status(&app, &state.status);
            }
        });
    }
}

#[tauri::command(rename_all = "camelCase")]
pub async fn connect_to_friend(
    app: AppHandle,
    state: State<'_, P2pState>,
    node_id: String,
    supabase_url: String,
    supabase_anon_key: String,
    access_token: String,
) -> Result<Value, String> {
    let (supabase_url, anon_key, access_token) = validate_auth_config(&supabase_url, &supabase_anon_key, &access_token)?;
    let user_id = verify_account(&reqwest::Client::new(), &supabase_url, &anon_key, &access_token).await?;
    let remote_id = EndpointId::from_str(node_id.trim())
        .map_err(|error| format!("Некорректный iroh NodeId друга: {error}"))?;
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
        .await
        .map_err(|error| format!("Не удалось открыть локальный Minecraft TCP-порт: {error}"))?;
    let local_port = listener.local_addr().map_err(|error| error.to_string())?.port();
    let control = state.control.clone();
    let endpoint = make_endpoint(&control).await?;
    let local_node_id = endpoint.id().to_string();
    let cancel = CancellationToken::new();
    {
        let mut current = control.lock().await;
        if current.guest_cancel.is_some() || current.host_cancel.is_some() {
            return Err("P2P guest-туннель уже запущен".into());
        }
        current.guest_cancel = Some(cancel.clone());
        current.status = P2pStatus {
            active: true,
            mode: Some("guest".into()),
            status: "listening".into(),
            node_id: Some(endpoint.id().to_string()),
            endpoint_addr: serde_json::to_value(endpoint.addr()).ok(),
            local_port: Some(local_port),
            peer_node_id: Some(remote_id.to_string()),
            ..P2pStatus::default()
        };
        emit_status(&app, &current.status);
    }
    tokio::spawn(guest_accept_loop(app, endpoint, listener, remote_id.clone(), access_token, cancel, control));
    Ok(json!({"nodeId":remote_id.to_string(),"localNodeId":local_node_id,"userId":user_id,"localHost":"127.0.0.1","localPort":local_port,"status":"listening"}))
}

#[tauri::command]
pub async fn stop_p2p_tunnel(app: AppHandle, state: State<'_, P2pState>) -> Result<bool, String> {
    let (host_cancel, guest_cancel, endpoint) = {
        let mut current = state.control.lock().await;
        current.status = P2pStatus { status: "stopping".into(), ..P2pStatus::default() };
        (
            current.host_cancel.take(),
            current.guest_cancel.take(),
            current.endpoint.take(),
        )
    };
    if let Some(cancel) = host_cancel { cancel.cancel(); }
    if let Some(cancel) = guest_cancel { cancel.cancel(); }
    if let Some(endpoint) = endpoint { endpoint.close().await; }
    {
        let mut current = state.control.lock().await;
        current.lan_port_tx = None;
        current.host_auth = None;
        current.status = P2pStatus { status: "idle".into(), ..P2pStatus::default() };
        emit_status(&app, &current.status);
    }
    Ok(true)
}

#[tauri::command]
pub async fn p2p_status(state: State<'_, P2pState>) -> Result<P2pStatus, String> {
    Ok(state.control.lock().await.status.clone())
}

#[tauri::command(rename_all = "camelCase")]
pub async fn ping_friend(
    app: AppHandle,
    state: State<'_, P2pState>,
    node_id: String,
) -> Result<u64, String> {
    let remote_id = EndpointId::from_str(node_id.trim())
        .map_err(|error| format!("Некорректный iroh NodeId друга: {error}"))?;
    let endpoint = make_endpoint(&state.control).await?;
    let started = Instant::now();
    let connection = endpoint
        .connect(remote_id.clone(), ALPN)
        .await
        .map_err(|error| format!("Проверка P2P-соединения не удалась: {error}"))?;
    let elapsed = started.elapsed().as_millis() as u64;
    connection.close(0u32.into(), b"ping complete");
    let mut current = state.control.lock().await;
    current.status.last_ping_ms = Some(elapsed);
    current.status.peer_node_id = Some(remote_id.to_string());
    let _ = app.emit("p2p:status", &current.status);
    Ok(elapsed)
}

pub async fn stop_on_exit(state: &P2pState) {
    let (host_cancel, guest_cancel, endpoint) = {
        let mut current = state.control.lock().await;
        current.host_auth = None;
        (current.host_cancel.take(), current.guest_cancel.take(), current.endpoint.take())
    };
    if let Some(cancel) = host_cancel { cancel.cancel(); }
    if let Some(cancel) = guest_cancel { cancel.cancel(); }
    if let Some(endpoint) = endpoint { endpoint.close().await; }
}

