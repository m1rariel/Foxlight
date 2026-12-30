import Foundation
import Darwin

// The game drives this transport from its frame loop. All descriptors are
// nonblocking; no callback enters JavaScriptCore from a background thread.
final class FoxNetwork {
    private final class Peer {
        let fd: Int32
        var connecting: Bool
        var input = Data()
        var output = Data()
        var lastRead = ProcessInfo.processInfo.systemUptime
        var lastWrite = ProcessInfo.processInfo.systemUptime
        var partialSince: Double?
        init(_ fd: Int32, connecting: Bool = false) { self.fd = fd; self.connecting = connecting }
    }
    private var listener: Int32 = -1
    private var hosting = false
    private var nextID = 1
    private var peers: [Int: Peer] = [:]
    private var events: [[Any]] = []
    private var eventBytes = 0
    private let queueLimit = 4 * 1024 * 1024
    private var now: Double { ProcessInfo.processInfo.systemUptime }
    var active: Bool { listener >= 0 || !peers.isEmpty }

    deinit { stop() }

    func call(_ op: String, _ id: Int, _ data: String) -> String {
        switch op {
        case "host":
            stop()
            hosting = true
            listener = makeSocket()
            guard listener >= 0 else { return fail("Не удалось создать сокет") }
            var reuse: Int32 = 1
            setsockopt(listener, SOL_SOCKET, SO_REUSEADDR, &reuse, socklen_t(MemoryLayout<Int32>.size))
            var address = sockaddr_in()
            address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
            address.sin_family = sa_family_t(AF_INET)
            address.sin_port = UInt16(38476).bigEndian
            let bound = withUnsafePointer(to: &address) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.bind(listener, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
            }
            guard bound == 0, Darwin.listen(listener, 3) == 0 else { return fail("Порт 38476 недоступен") }
            _ = event("listen", 0, localAddress())
            return "1"
        case "join":
            stop()
            var address = sockaddr_in()
            address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
            address.sin_family = sa_family_t(AF_INET)
            address.sin_port = UInt16(38476).bigEndian
            guard data.utf8.count <= 15, inet_pton(AF_INET, data, &address.sin_addr) == 1 else {
                return fail("Неверный IPv4 адрес")
            }
            let fd = makeSocket()
            guard fd >= 0 else { return fail("Не удалось создать сокет") }
            let result = withUnsafePointer(to: &address) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.connect(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
            }
            guard result == 0 || errno == EINPROGRESS else {
                Darwin.close(fd)
                return fail("Не удалось подключиться")
            }
            peers[1] = Peer(fd, connecting: result != 0)
            if result == 0 { _ = event("open", 1, "") }
            return "1"
        case "stop": stop(); return "1"
        case "drop": disconnect(id); return "1"
        case "identity": return UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        case "code": return String(Int.random(in: 100000...999999))
        case "send":
            guard let peer = peers[id], !peer.connecting, !data.contains("\n"),
                  data.utf8.count <= (hosting ? 1024 * 1024 : 4096),
                  peer.output.count + data.utf8.count + 1 <= queueLimit else { return "0" }
            if peer.output.isEmpty { peer.lastWrite = now }
            peer.output.append(contentsOf: data.utf8)
            peer.output.append(10)
            return "1"
        case "poll":
            pump()
            let bytes = (try? JSONSerialization.data(withJSONObject: events)) ?? Data("[]".utf8)
            events.removeAll(keepingCapacity: true)
            eventBytes = 0
            return String(decoding: bytes, as: UTF8.self)
        default: return "0"
        }
    }

    private func makeSocket() -> Int32 {
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { return -1 }
        guard fcntl(fd, F_SETFL, O_NONBLOCK) == 0,
              fcntl(fd, F_SETFD, FD_CLOEXEC) == 0 else { Darwin.close(fd); return -1 }
        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))
        setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &yes, socklen_t(MemoryLayout<Int32>.size))
        return fd
    }

    private func event(_ type: String, _ id: Int, _ value: String) -> Bool {
        // A flooding peer must still leave room for its error/close records.
        let countLimit = type == "data" ? 240 : 256
        let byteLimit = type == "data" ? queueLimit - 65536 : queueLimit
        guard events.count < countLimit, eventBytes + value.utf8.count <= byteLimit else { return false }
        events.append([type, id, value]); eventBytes += value.utf8.count
        return true
    }

    private func fail(_ message: String) -> String {
        stop()
        _ = event("error", 0, message)
        return "0"
    }

    private func stop() {
        if listener >= 0 { Darwin.close(listener) }
        listener = -1
        for peer in peers.values { Darwin.close(peer.fd) }
        peers.removeAll()
        events.removeAll(); eventBytes = 0
        hosting = false; nextID = 1
    }

    private func disconnect(_ id: Int, error: String? = nil) {
        guard let peer = peers.removeValue(forKey: id) else { return }
        Darwin.close(peer.fd)
        if let error { _ = event("error", id, error) }
        _ = event("close", id, "")
    }

    private func pump() {
        // Bound work even if a remote machine continuously floods the listener.
        if listener >= 0 {
            for _ in 0..<8 {
                let fd = accept(listener, nil, nil)
                if fd < 0 { break }
                guard peers.count < 3, events.count < 240,
                      fcntl(fd, F_SETFL, O_NONBLOCK) == 0,
                      fcntl(fd, F_SETFD, FD_CLOEXEC) == 0 else { Darwin.close(fd); continue }
                var yes: Int32 = 1
                setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))
                setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &yes, socklen_t(MemoryLayout<Int32>.size))
                peers[nextID] = Peer(fd)
                _ = event("open", nextID, "")
                nextID += 1
            }
        }
        for (id, peer) in Array(peers) {
            if peer.connecting {
                var descriptor = pollfd(fd: peer.fd, events: Int16(POLLOUT), revents: 0)
                if Darwin.poll(&descriptor, 1, 0) > 0 {
                    var error: Int32 = 0
                    var size = socklen_t(MemoryLayout<Int32>.size)
                    guard getsockopt(peer.fd, SOL_SOCKET, SO_ERROR, &error, &size) == 0, error == 0 else {
                        disconnect(id, error: "Не удалось подключиться"); continue
                    }
                    peer.connecting = false
                    _ = event("open", id, "")
                } else {
                    if now - peer.lastRead > 10 { disconnect(id, error: "Время подключения истекло") }
                    continue
                }
            }
            if now - peer.lastRead > 30 || (!peer.output.isEmpty && now - peer.lastWrite > 10)
                || (peer.partialSince.map { now - $0 > 10 } ?? false) {
                disconnect(id, error: "Время ожидания сети истекло"); continue
            }
            if !peer.output.isEmpty {
                let sent = peer.output.withUnsafeBytes { Darwin.send(peer.fd, $0.baseAddress, min($0.count, 256 * 1024), 0) }
                if sent > 0 { peer.output.removeFirst(sent); peer.lastWrite = now }
                else if sent == 0 || (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                    disconnect(id, error: "Соединение потеряно"); continue
                }
            }
            var buffer = [UInt8](repeating: 0, count: 16384)
            let limit = hosting ? 4096 : 1024 * 1024
            for _ in 0..<16 {
                // Reserve terminal-event space; backpressure instead of losing records.
                if events.count >= 240 || eventBytes > queueLimit - limit { break }
                let count = recv(peer.fd, &buffer, buffer.count, 0)
                if count < 0 {
                    if errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR { disconnect(id, error: "Ошибка чтения сети") }
                    break
                }
                if count == 0 { disconnect(id); break }
                peer.lastRead = now
                if peer.input.isEmpty { peer.partialSince = now }
                peer.input.append(contentsOf: buffer.prefix(count))
                var invalid = false
                while let newline = peer.input.firstIndex(of: 10) {
                    let length = peer.input.distance(from: peer.input.startIndex, to: newline)
                    let bytes = peer.input.prefix(length)
                    // Foundation's UTF-8 conversion validates but consumes a BOM;
                    // the wire contract preserves every character of the line.
                    guard length <= limit, String(data: bytes, encoding: .utf8) != nil,
                          event("data", id, String(decoding: bytes, as: UTF8.self)) else { invalid = true; break }
                    peer.input.removeFirst(length + 1)
                    peer.partialSince = peer.input.isEmpty ? nil : now
                }
                if invalid || peer.input.count > limit {
                    disconnect(id, error: "Недопустимая строка сети"); break
                }
            }
        }
    }

    private func localAddress() -> String {
        var interfaces: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&interfaces) == 0 else { return "127.0.0.1" }
        defer { freeifaddrs(interfaces) }
        var current = interfaces
        while let item = current {
            defer { current = item.pointee.ifa_next }
            guard let address = item.pointee.ifa_addr, Int32(address.pointee.sa_family) == AF_INET,
                  item.pointee.ifa_flags & UInt32(IFF_UP) != 0,
                  item.pointee.ifa_flags & UInt32(IFF_LOOPBACK) == 0 else { continue }
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            if getnameinfo(address, socklen_t(address.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 {
                return String(cString: host)
            }
        }
        return "127.0.0.1"
    }
}
