package osy.skins;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.ByteArrayInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.instrument.ClassFileTransformer;
import java.lang.instrument.Instrumentation;
import java.lang.reflect.Constructor;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.ProtectionDomain;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.BiFunction;

/**
 * Показывает в игре скины игроков OsyLauncher: свой и друзей.
 * Библиотека authlib спрашивает, какие текстуры у игрока, — для знакомых ников отвечаем мы,
 * а картинку отдаём с 127.0.0.1. Файлы игры не меняются; при любой ошибке игра работает как обычно.
 *
 * Ещё агент пускает игрока без лицензии в мир друга сразу из лаунчера (-Dosy.lan=true).
 * Игра и так разрешает это для миров из списка «Сетевая игра»: отказ сервера сессий она пропускает.
 * При заходе по адресу она этого не делает, поэтому запрос просто не отправляем. Решает всё равно мир друга:
 * обычный сервер с проверкой лицензии такого игрока не впустит.
 */
public final class Agent {
    private static final String KEY = "osy.skins.";
    private static final boolean LAN = Boolean.getBoolean("osy.lan");
    private static File dir;
    private static int port;
    private static volatile Map<String, String[]> players = Collections.emptyMap();
    private static volatile long checked, stamp;
    private static final Map<String, Object> originals = new ConcurrentHashMap<>();

    public static void premain(String args, Instrumentation inst) {
        try {
            dir = new File(args);
            final ServerSocket server = new ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"));
            port = server.getLocalPort();
            Thread thread = new Thread(() -> serve(server), "OsyLauncher skins");
            thread.setDaemon(true);
            thread.start();
            hook("getTextures", Agent::textures);
            hook("getPackedTextures", Agent::packed);
            hook("unpackTextures", Agent::unpacked);
            hook("before", Agent::before);
            inst.addTransformer(new ClassFileTransformer() {
                @Override
                public byte[] transform(ClassLoader loader, String name, Class<?> type, ProtectionDomain domain, byte[] bytes) {
                    if (name == null || !name.startsWith("com/mojang/authlib/") || !name.endsWith("SessionService")) return null;
                    try {
                        byte[] out = new Patch(bytes).apply();
                        if (out != null) System.out.println("[OsySkins] ready: " + name);
                        return out;
                    } catch (Throwable error) {
                        System.out.println("[OsySkins] skipped: " + error);
                        return null;
                    }
                }
            });
        } catch (Throwable error) {
            System.out.println("[OsySkins] off: " + error);
        }
    }

    /** Мост лежит в системных свойствах: его видит любой загрузчик классов (Forge, Fabric, LaunchWrapper). */
    private static void hook(String name, BiFunction<Object, Object, Object> body) {
        System.getProperties().put(KEY + name, (BiFunction<Object, Object, Object>) (result, argument) -> {
            try {
                return body.apply(result, argument);
            } catch (Throwable error) {
                return name.equals("before") ? argument : result;
            }
        });
    }

    // ---------- список скинов ----------
    private static String[] find(Object profile) throws Exception {
        if (profile == null) return null;
        Object name = get(profile, "getName", "name");
        if (name == null) return null;
        long now = System.currentTimeMillis();
        if (now - checked > 2000) {
            checked = now;
            File list = new File(dir, "players.txt");
            long modified = list.lastModified();
            if (modified != stamp) {
                Map<String, String[]> next = new HashMap<>();
                if (list.isFile()) for (String line : Files.readAllLines(list.toPath(), StandardCharsets.UTF_8)) {
                    String[] parts = line.split("\t");
                    if (parts.length == 3 && parts[2].matches("[0-9a-f]{40}")) next.put(parts[0].toLowerCase(Locale.ROOT), parts);
                }
                players = next;
                stamp = modified;
            }
        }
        return players.get(name.toString().toLowerCase(Locale.ROOT));
    }

    private static Object get(Object target, String... names) throws Exception {
        for (String name : names) {
            try {
                return target.getClass().getMethod(name).invoke(target);
            } catch (NoSuchMethodException ignored) {
            }
        }
        return null;
    }

    private static String url(String hash) {
        return "http://127.0.0.1:" + port + "/texture/" + hash;
    }

    private static Object texture(ClassLoader loader, String[] player) throws Exception {
        Class<?> type = Class.forName("com.mojang.authlib.minecraft.MinecraftProfileTexture", false, loader);
        Map<String, String> metadata = player[1].equals("slim") ? Collections.singletonMap("model", "slim") : Collections.<String, String>emptyMap();
        try {
            return type.getConstructor(String.class, Map.class).newInstance(url(player[2]), metadata);
        } catch (NoSuchMethodException old) {
            return type.getConstructor(String.class).newInstance(url(player[2]));
        }
    }

    // ---------- ответы authlib ----------
    /** До 1.20.1: карта текстур игрока. */
    @SuppressWarnings({"unchecked", "rawtypes"})
    private static Object textures(Object result, Object profile) {
        try {
            String[] player = find(profile);
            if (player == null) return result;
            ClassLoader loader = profile.getClass().getClassLoader();
            Class type = Class.forName("com.mojang.authlib.minecraft.MinecraftProfileTexture$Type", false, loader);
            Map next = result == null ? new HashMap() : new HashMap((Map) result);
            next.put(Enum.valueOf(type, "SKIN"), texture(loader, player));
            return next;
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    /** С 1.20.2: игра сначала просит упакованные текстуры… */
    private static Object packed(Object result, Object profile) {
        try {
            String[] player = find(profile);
            if (player == null) return result;
            Object id = get(profile, "getId", "id");
            String json = "{\"timestamp\":0,\"profileId\":\"" + String.valueOf(id).replace("-", "") + "\",\"profileName\":\"" + player[0] + "\",\"textures\":{\"SKIN\":{\"url\":\"" + url(player[2]) + "\""
                + (player[1].equals("slim") ? ",\"metadata\":{\"model\":\"slim\"}" : "") + "}}}";
            String value = Base64.getEncoder().encodeToString(json.getBytes(StandardCharsets.UTF_8));
            Class<?> type = Class.forName("com.mojang.authlib.properties.Property", false, profile.getClass().getClassLoader());
            if (result != null) originals.put(value, result);
            return type.getConstructor(String.class, String.class).newInstance("textures", value);
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    private static String[] ours(Object property) throws Exception {
        if (property == null) return null;
        String value = String.valueOf(get(property, "getValue", "value"));
        String json = new String(Base64.getDecoder().decode(value), StandardCharsets.UTF_8), mark = url("");
        int at = json.indexOf(mark);
        if (at < 0) return null;
        return new String[] {value, json.contains("\"model\":\"slim\"") ? "slim" : "classic", json.substring(at + mark.length(), at + mark.length() + 40)};
    }

    /** …потом распаковывает их. Наши ссылки authlib не знает, поэтому ей отдаём исходные (или пустые). */
    private static Object before(Object ignored, Object property) {
        try {
            String[] player = ours(property);
            if (player == null) return property;
            Object original = originals.get(player[0]);
            if (original != null) return original;
            return property.getClass().getConstructor(String.class, String.class).newInstance("textures", Base64.getEncoder().encodeToString("{\"textures\":{}}".getBytes(StandardCharsets.UTF_8)));
        } catch (Exception error) {
            return property;
        }
    }

    private static Object unpacked(Object result, Object property) {
        try {
            String[] player = ours(property);
            if (player == null) return result;
            ClassLoader loader = property.getClass().getClassLoader();
            Class<?> type = Class.forName("com.mojang.authlib.minecraft.MinecraftProfileTextures", false, loader);
            Class<?> part = Class.forName("com.mojang.authlib.minecraft.MinecraftProfileTexture", false, loader);
            Class<?> state = Class.forName("com.mojang.authlib.SignatureState", false, loader);
            Constructor<?> make = type.getConstructor(part, part, part, state);
            Object cape = result == null ? null : get(result, "cape"), elytra = result == null ? null : get(result, "elytra");
            return make.newInstance(texture(loader, player), cape, elytra, state.getField("SIGNED").get(null));
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    // ---------- картинки ----------
    private static void serve(ServerSocket server) {
        while (true) {
            try (Socket socket = server.accept()) {
                socket.setSoTimeout(3000);
                BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.ISO_8859_1));
                String request = in.readLine();
                for (String line = request; line != null && !line.isEmpty(); line = in.readLine()) { /* заголовки не нужны */ }
                byte[] body = null;
                if (request != null && request.matches("(GET|HEAD) /texture/[0-9a-f]{40} HTTP/1\\.[01]")) {
                    String hash = request.split(" ")[1].substring(9);
                    File file = new File(dir, hash + ".png");
                    if (file.isFile()) body = Files.readAllBytes(file.toPath());
                    for (String[] player : players.values()) if (player[2].equals(hash)) System.out.println("[OsySkins] " + player[0]);
                }
                OutputStream out = socket.getOutputStream();
                String head = body == null ? "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                    : "HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n";
                out.write(head.getBytes(StandardCharsets.ISO_8859_1));
                if (body != null && request.startsWith("GET")) out.write(body);
                out.flush();
            } catch (Throwable ignored) {
                if (server.isClosed()) return;
            }
        }
    }

    // ---------- правка класса ----------
    /** Исходный метод получает имя osy$…, а под прежним именем встаёт обёртка, которая зовёт его и мост. */
    private static final class Patch {
        private static final List<String> TARGETS = Arrays.asList(
            "getTextures(Lcom/mojang/authlib/GameProfile;Z)Ljava/util/Map;",
            "getPackedTextures(Lcom/mojang/authlib/GameProfile;)Lcom/mojang/authlib/properties/Property;",
            "unpackTextures(Lcom/mojang/authlib/properties/Property;)Lcom/mojang/authlib/minecraft/MinecraftProfileTextures;");
        private final byte[] bytes;
        private final ByteArrayOutputStream extra = new ByteArrayOutputStream();
        private final DataOutputStream pool = new DataOutputStream(extra);
        private int count, self;

        Patch(byte[] bytes) {
            this.bytes = bytes;
        }

        byte[] apply() throws Exception {
            DataInputStream in = new DataInputStream(new ByteArrayInputStream(bytes));
            in.readInt();
            in.readInt();
            count = in.readUnsignedShort();
            String[] text = new String[count];
            for (int i = 1; i < count; i++) {
                int tag = in.readUnsignedByte();
                switch (tag) {
                    case 1: text[i] = in.readUTF(); break;
                    case 3: case 4: case 9: case 10: case 11: case 12: case 17: case 18: in.readInt(); break;
                    case 5: case 6: in.readLong(); i++; break;
                    case 15: in.readByte(); in.readShort(); break;
                    case 7: case 8: case 16: case 19: case 20: in.readShort(); break;
                    default: throw new IllegalStateException("tag " + tag);
                }
            }
            int poolEnd = bytes.length - in.available();
            if ((in.readUnsignedShort() & 0x200) != 0) return null;
            self = in.readUnsignedShort();
            in.readUnsignedShort();
            in.skipBytes(in.readUnsignedShort() * 2);
            members(in);
            int methodsAt = bytes.length - in.available(), methods = in.readUnsignedShort();
            byte[] out = bytes.clone();
            ByteArrayOutputStream added = new ByteArrayOutputStream();
            int found = 0;
            for (int m = 0; m < methods; m++) {
                int at = bytes.length - in.available(), access = in.readUnsignedShort(), name = in.readUnsignedShort(), type = in.readUnsignedShort();
                attributes(in);
                boolean join = LAN && text[name].equals("joinServer") && text[type].endsWith(";)V");
                if ((access & 0x508) != 0 || !join && !TARGETS.contains(text[name] + text[type])) continue;
                int renamed = utf("osy$" + text[name]);
                out[at + 2] = (byte) (renamed >> 8);
                out[at + 3] = (byte) renamed;
                added.write(join ? empty(access, name, type) : wrapper(access, name, type, renamed, text[name], text[type]));
                found++;
            }
            if (found == 0) return null;
            int end = bytes.length - in.available();
            ByteArrayOutputStream result = new ByteArrayOutputStream();
            DataOutputStream data = new DataOutputStream(result);
            data.write(out, 0, 8);
            data.writeShort(count);
            data.write(out, 10, poolEnd - 10);
            data.write(extra.toByteArray());
            data.write(out, poolEnd, methodsAt - poolEnd);
            data.writeShort(methods + found);
            data.write(out, methodsAt + 2, end - methodsAt - 2);
            data.write(added.toByteArray());
            data.write(out, end, out.length - end);
            return result.toByteArray();
        }

        private void members(DataInputStream in) throws Exception {
            for (int n = in.readUnsignedShort(); n > 0; n--) {
                in.skipBytes(6);
                attributes(in);
            }
        }

        private void attributes(DataInputStream in) throws Exception {
            for (int n = in.readUnsignedShort(); n > 0; n--) {
                in.readUnsignedShort();
                int length = in.readInt();
                if (in.skipBytes(length) != length) throw new IllegalStateException("attribute");
            }
        }

        private int utf(String value) throws Exception { pool.writeByte(1); pool.writeUTF(value); return count++; }
        private int ref(int tag, int a) throws Exception { pool.writeByte(tag); pool.writeShort(a); return count++; }
        private int ref(int tag, int a, int b) throws Exception { pool.writeByte(tag); pool.writeShort(a); pool.writeShort(b); return count++; }
        private int type(String name) throws Exception { return ref(7, utf(name)); }
        private int call(int tag, String owner, String name, String desc) throws Exception { return ref(tag, type(owner), ref(12, utf(name), utf(desc))); }

        private byte[] wrapper(int access, int nameIndex, int typeIndex, int renamed, String name, String desc) throws Exception {
            boolean flag = desc.contains(";Z)");
            int result = flag ? 3 : 2;
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            DataOutputStream code = new DataOutputStream(body);
            code.writeByte(0x2a); // this
            if (name.equals("unpackTextures")) {
                bridge(code, "before");
                code.writeByte(0x01);
                code.writeByte(0x2b);
                apply(code, desc.substring(2, desc.indexOf(';')));
            } else code.writeByte(0x2b);
            if (flag) code.writeByte(0x1c);
            code.writeByte(0xb6); // this.osy$…(…)
            code.writeShort(ref(10, self, ref(12, renamed, typeIndex)));
            code.writeByte(0x3a);
            code.writeByte(result);
            bridge(code, name);
            code.writeByte(0x19);
            code.writeByte(result);
            code.writeByte(0x2b);
            apply(code, desc.substring(desc.indexOf(')') + 2, desc.length() - 1));
            code.writeByte(0xb0);

            ByteArrayOutputStream method = new ByteArrayOutputStream();
            DataOutputStream data = new DataOutputStream(method);
            data.writeShort(access);
            data.writeShort(nameIndex);
            data.writeShort(typeIndex);
            data.writeShort(1);
            data.writeShort(utf("Code"));
            data.writeInt(12 + body.size());
            data.writeShort(6);
            data.writeShort(result + 1);
            data.writeInt(body.size());
            data.write(body.toByteArray());
            data.writeShort(0);
            data.writeShort(0);
            return method.toByteArray();
        }

        /** Метод, который ничего не делает. */
        private byte[] empty(int access, int nameIndex, int typeIndex) throws Exception {
            ByteArrayOutputStream method = new ByteArrayOutputStream();
            DataOutputStream data = new DataOutputStream(method);
            data.writeShort(access);
            data.writeShort(nameIndex);
            data.writeShort(typeIndex);
            data.writeShort(1);
            data.writeShort(utf("Code"));
            data.writeInt(13);
            data.writeShort(0);
            data.writeShort(8);
            data.writeInt(1);
            data.writeByte(0xb1);
            data.writeShort(0);
            data.writeShort(0);
            return method.toByteArray();
        }

        private void bridge(DataOutputStream code, String name) throws Exception {
            code.writeByte(0xb8);
            code.writeShort(call(10, "java/lang/System", "getProperties", "()Ljava/util/Properties;"));
            code.writeByte(0x13);
            code.writeShort(ref(8, utf(KEY + name)));
            code.writeByte(0xb6);
            code.writeShort(call(10, "java/util/Properties", "get", "(Ljava/lang/Object;)Ljava/lang/Object;"));
            code.writeByte(0xc0);
            code.writeShort(type("java/util/function/BiFunction"));
        }

        private void apply(DataOutputStream code, String cast) throws Exception {
            code.writeByte(0xb9);
            code.writeShort(call(11, "java/util/function/BiFunction", "apply", "(Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;"));
            code.writeByte(3);
            code.writeByte(0);
            code.writeByte(0xc0);
            code.writeShort(type(cast));
        }
    }
}
