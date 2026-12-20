import AppKit
import WebKit

// The native host only permits reading the board and confirming an exact
// revision of a numbered manual test. All state changes go through board.mjs.
struct BoardError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

struct Board {
    let root: URL
    // A moved checkout must never silently reconnect to its former location.
    static func adjacentProject(to application: URL) -> URL? {
        let candidate = application.resolvingSymlinksInPath()
            .deletingLastPathComponent().deletingLastPathComponent()
        guard FileManager.default.fileExists(atPath:candidate.appendingPathComponent("tracker/board.mjs").path) else { return nil }
        return candidate
    }
    func run(_ command: [String]) throws -> String {
        guard let node = ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"]
            .first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else {
            throw BoardError(message: "Нужен Node.js 18 или новее.")
        }
        let proc = Process(), pipe = Pipe()
        proc.executableURL = URL(fileURLWithPath: node)
        proc.currentDirectoryURL = root
        proc.arguments = ["tracker/board.mjs"] + command
        proc.standardOutput = pipe
        proc.standardError = pipe
        try proc.run()
        let bytes = pipe.fileHandleForReading.readDataToEndOfFile()
        proc.waitUntilExit()
        let text = String(decoding: bytes, as: UTF8.self)
        guard proc.terminationStatus == 0 else { throw BoardError(message: text) }
        return text
    }
    func page() throws -> String {
        let html = try run(["page"])
        guard html.hasPrefix("<!doctype html>") else { throw BoardError(message: "Не удалось открыть панель") }
        return html
    }
    func confirm(_ id: String, _ revision: String) throws {
        guard id.range(of: "^[0-9]{2,6}$",options:.regularExpression) != nil,
              revision.range(of: "^[a-f0-9]{64}$",options:.regularExpression) != nil else {
            throw BoardError(message: "Неизвестный номер или версия проверки.")
        }
        _ = try run(["confirm",id,revision])
    }
}
@main
final class Tracker: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var board: Board!
    static func main() {
        if CommandLine.arguments.contains("--self-test") {
            do {
                guard let root = Board.adjacentProject(to:Bundle.main.bundleURL) else {
                    throw BoardError(message:"Трекер должен находиться в outputs проекта.")
                }
                let b = Board(root:root)
                let html = try b.page()
                guard html.contains("Подтвердить проверку") else { throw BoardError(message:"Нет кнопки") }
                print("OK · Tracker → board.mjs → HTML · \(root.path)")
            } catch { fputs(error.localizedDescription+"\n",stderr); exit(1) }
            return
        }
        let app = NSApplication.shared
        let delegate = Tracker()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        let base = Bundle.main.bundleURL.resolvingSymlinksInPath().deletingLastPathComponent().deletingLastPathComponent()
        var target = Board.adjacentProject(to:Bundle.main.bundleURL)
        if target == nil {
            let open = NSOpenPanel()
            open.message = "Выберите папку проекта Foxlight с доверенным скриптом tracker/board.mjs"
            open.canChooseDirectories=true
            open.canChooseFiles=false
            open.directoryURL=base
            guard open.runModal() == .OK, let url=open.url,
                  FileManager.default.fileExists(atPath:url.appendingPathComponent("tracker/board.mjs").path) else { NSApp.terminate(nil); return }
            target=url
        }
        guard let target else { NSApp.terminate(nil); return }
        board = Board(root:target)
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name:"foxlight")
        web = WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate=self
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:1150,height:750),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        window.title="Foxlight · Проверки и задачи"
        window.representedURL=target
        window.contentView=web
        window.isReleasedWhenClosed=false
        window.minSize=NSSize(width:445,height:440)
        let menu=NSMenu(), sub=NSMenu()
        menu.addItem(withTitle:"Foxlight Tracker",action:nil,keyEquivalent:"").submenu=sub
        sub.addItem(withTitle:"Обновить",action:#selector(refresh),keyEquivalent:"r").target=self
        sub.addItem(withTitle:"Закрыть",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        sub.addItem(withTitle:"Завершить",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        NSApp.mainMenu=menu
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        refresh()
    }
    @objc func refresh() {
        do { web.loadHTMLString(try board.page(),baseURL:nil) }
        catch { NSAlert(error:error).runModal() }
    }
    func webView(_ view:WKWebView, decidePolicyFor action:WKNavigationAction,
                 decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        decisionHandler(action.request.url?.absoluteString == "about:blank" ? .allow : .cancel)
    }
    func userContentController(_ controller:WKUserContentController, didReceive msg:WKScriptMessage) {
        guard msg.frameInfo.isMainFrame, msg.webView === web, let data=msg.body as? [String:String] else {return}
        if data["action"]=="refresh" { refresh(); return }
        guard data["action"]=="confirm", let id=data["id"], let rev=data["revision"] else { return }
        do {
            try board.confirm(id, rev)
            let html=try board.page().replacingOccurrences(of:"/*REOPEN*/null",with:"'"+id+"'")
            web.loadHTMLString(html,baseURL:nil)
        } catch {
            NSAlert(error:error).runModal()
            refresh()
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
}
