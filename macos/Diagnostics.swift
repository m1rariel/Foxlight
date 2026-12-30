import Foundation
import JavaScriptCore

// The game and URLSession delegates run on the main queue. Each kind owns one
// request. A late callback can only update its original slot after cancellation.
final class DiagnosticsTransport {
    private final class Slot: NSObject, URLSessionDataDelegate, @unchecked Sendable {
        var status = "pending"
        var task: URLSessionDataTask?

        func start(_ request: URLRequest) {
            let config = URLSessionConfiguration.ephemeral
            config.httpShouldSetCookies = false
            config.httpCookieStorage = nil
            config.urlCredentialStorage = nil
            config.urlCache = nil
            config.timeoutIntervalForResource = 10
            let session = URLSession(configuration: config, delegate: self, delegateQueue: .main)
            task = session.dataTask(with: request)
            task?.resume()
            session.finishTasksAndInvalidate()
        }

        func urlSession(_ session: URLSession, task: URLSessionTask,
                        willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                        completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }

        func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                        completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
            status = (response as? HTTPURLResponse)?.statusCode == 204 ? "success" : "failed"
            completionHandler(.cancel) // Never download a response body.
        }

        func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
            if status == "pending" { status = "failed" }
            self.task = nil
        }
    }

    private let endpoint: URL?
    private var slots: [String:Slot] = [:]

    init(offline: Bool = false) {
        if !offline, let file = Bundle.main.url(forResource: "diagnostics-url", withExtension: "txt"),
           let text = try? String(contentsOf: file, encoding: .utf8),
           let url = URLComponents(string: text), url.scheme == "https", url.host?.isEmpty == false,
           url.user == nil, url.password == nil, url.query == nil, url.fragment == nil {
            endpoint = url.url
        } else { endpoint = nil }
    }

    func call(_ op: String, _ kind: String, _ body: String) -> String {
        guard let endpoint, kind == "statistics" || kind == "crashes" else { return "failed" }
        if op == "cancel" {
            slots.removeValue(forKey: kind)?.task?.cancel()
            return "failed"
        }
        if op == "poll" {
            let status = slots[kind]?.status ?? "failed"
            if status != "pending" { slots.removeValue(forKey: kind) }
            return status
        }
        guard op == "start", slots[kind] == nil, body.utf8.count <= 8192,
              let packet = try? JSONSerialization.jsonObject(with: Data(body.utf8)) as? [String:Any],
              packet["schema"] as? Int == 1, packet["kind"] as? String == kind,
              let receipt = packet["receipt"] as? String, receipt.utf8.count == 32,
              receipt.utf8.allSatisfy({ (48...57).contains($0) || (97...102).contains($0) }),
              let action = packet["action"] as? String,
              (action == "erase" && packet.count == 4) ||
              (action == "submit" && packet.count == 5 && packet["record"] is [String:Any])
        else { return "failed" }
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Foxlight", forHTTPHeaderField: "User-Agent")
        request.httpBody = Data(body.utf8)
        let slot = Slot()
        slots[kind] = slot
        slot.start(request)
        return "pending"
    }

    func install(_ context: JSContext, store: SaveStore) {
        let read: @convention(block) () -> String? = { store.readDiagnostics() }
        let replace: @convention(block) (String, String) -> Bool = {
            store.replaceDiagnostics(expected: $0, value: $1)
        }
        let transport: @convention(block) (String, String, String) -> String = { self.call($0, $1, $2) }
        let randomID: @convention(block) () -> String = {
            UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        }
        let os = ProcessInfo.processInfo.operatingSystemVersion
        let info = ["version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0",
                    "osVersion": "\(os.majorVersion).\(os.minorVersion).\(os.patchVersion)",
                    "endpoint": endpoint?.absoluteString ?? ""]
        context.setObject(info, forKeyedSubscript: "nativeDiagnosticsInfo" as NSString)
        context.setObject(read, forKeyedSubscript: "nativeReadDiagnostics" as NSString)
        context.setObject(replace, forKeyedSubscript: "nativeReplaceDiagnostics" as NSString)
        context.setObject(transport, forKeyedSubscript: "nativeDiagnosticsTransport" as NSString)
        context.setObject(randomID, forKeyedSubscript: "nativeRandomID" as NSString)
    }
}
