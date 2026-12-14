import Cocoa
import WebKit
import UniformTypeIdentifiers

// The only writable data owned by the app is the user's journal and its local backup.
struct Journal {
    let url: URL
    let fm = FileManager.default
    init() {
        url = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("我的日历", isDirectory: true).appendingPathComponent("journal.json")
    }
    func read() throws -> Data {
        if !fm.fileExists(atPath: url.path) {
            try write(Data(#"{"version":1,"events":[],"favorites":[]}"#.utf8))
        }
        let raw = try Data(contentsOf:url)
        try check(raw)
        return raw
    }
    func check(_ data:Data) throws {
        guard let o = try JSONSerialization.jsonObject(with:data) as? [String:Any], o["version"] as? Int == 1,
            o["events"] is [[String:Any]], o["favorites"] is [Int] else { throw CocoaError(.fileReadCorruptFile) }
    }
    func write(_ data:Data) throws {
        try check(data)
        let dir = url.deletingLastPathComponent()
        try fm.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        if fm.fileExists(atPath:url.path) {
            let old = try Data(contentsOf:url)
            if old == data { return }
            let backup = dir.appendingPathComponent("journal.previous.json")
            let last = (try? fm.attributesOfItem(atPath:backup.path)[.modificationDate]) as? Date
            if last == nil || Date().timeIntervalSince(last!) > 3600 {
                try check(old)
                try old.write(to:backup,options:.atomic)
            }
        }
        try data.write(to:url,options:.atomic)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply, WKScriptMessageHandler {
    private let journal = Journal()
    private var window: NSWindow!
    private var web: WKWebView!
    private let page = Bundle.main.resourceURL!.appendingPathComponent("web/index.html")
    private lazy var factSources: Set<String> = {
        let file = page.deletingLastPathComponent().appendingPathComponent("sources.json")
        guard let data = try? Data(contentsOf: file),
              let urls = try? JSONDecoder().decode([String].self, from: data) else { return [] }
        return Set(urls)
    }()
    private var dirty = false
    private var lastData:Data?
    func applicationDidFinishLaunching(_ notification:Notification) {
        NSApp.setActivationPolicy(.regular)
        installMenu()
        let frame = NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1440,height:900)
        let size = NSSize(width:min(1120,frame.width-36),height:min(782,frame.height-54))
        window = NSWindow(contentRect:NSRect(origin:.zero,size:size),styleMask:[.titled,.closable,.resizable,.miniaturizable],
                          backing:.buffered,defer:false)
        window.title="我的日历"
        window.delegate=self
        window.contentMinSize=NSSize(width:966,height:620)
        window.isReleasedWhenClosed=false
        window.titlebarAppearsTransparent=true
        window.titlebarSeparatorStyle = .none
        // Match the calendar's paper surround when macOS switches appearance.
        window.backgroundColor = NSColor(name: nil) { appearance in
            appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
                ? NSColor(srgbRed: 23/255, green: 22/255, blue: 23/255, alpha: 1)
                : NSColor(srgbRed: 242/255, green: 238/255, blue: 232/255, alpha: 1)
        }
        window.center()
        window.setFrameAutosaveName("MyCalendarDesk")
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically=false
        let cc=config.userContentController
        cc.addScriptMessageHandler(self,contentWorld:.page,name:"journal")
        cc.add(self,name:"copyQuote")
        web=WKWebView(frame:NSRect(origin:.zero,size:size),configuration:config)
        web.navigationDelegate=self
        web.uiDelegate=self
        web.allowsBackForwardNavigationGestures=false
        window.contentView=web
        do { try displayData() }
        catch {
            let a=NSAlert()
            a.messageText="我的日历无法读取本地记录"
            a.informativeText="没有覆盖原文件。请检查 ~/Library/Application Support/我的日历/ 中的 journal.json 或恢复备份。\n"+error.localizedDescription
            a.runModal()
            NSApp.terminate(nil)
            return
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }
    func displayData() throws {
        let data=try journal.read()
        lastData=data
        let cc=web.configuration.userContentController
        cc.removeAllUserScripts()
        let js="window.localSeed='"+data.base64EncodedString()+"';"
        cc.addUserScript(WKUserScript(source:js,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        web.loadFileURL(page,allowingReadAccessTo:page.deletingLastPathComponent())
    }
    func webView(_ webView:WKWebView, decidePolicyFor action:WKNavigationAction, decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        let target=action.request.url?.standardizedFileURL
        if action.navigationType == .linkActivated, action.sourceFrame.isMainFrame,
           let u=action.request.url, u.scheme=="https" {
            let photo = u.host=="cn.bing.com" && u.path=="/th" && u.query?.hasPrefix("id=OHR.")==true
            if photo || factSources.contains(u.absoluteString) { NSWorkspace.shared.open(u) }
        }
        decisionHandler(target==page.standardizedFileURL && action.targetFrame?.isMainFrame==true ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        do {try displayData()} catch {NSAlert(error:error).runModal()}
    }
    func userContentController(_ controller:WKUserContentController, didReceive message:WKScriptMessage, replyHandler:@escaping (Any?,String?)->Void) {
        guard message.frameInfo.isMainFrame, message.name=="journal", let raw=message.body as? String else {replyHandler(nil,"格式错误");return}
        do {
            try journal.write(Data(raw.utf8))
            dirty=false
            lastData=Data(raw.utf8)
            replyHandler(true,nil)
        } catch {dirty=true;replyHandler(nil,error.localizedDescription)}
    }
    func userContentController(_ controller:WKUserContentController, didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.name=="copyQuote", let text=message.body as? String, text.count<2000 else {return}
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text,forType:.string)
    }
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String, initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){
        let a=NSAlert()
        a.messageText=message
        a.addButton(withTitle:"取消")
        let button=a.addButton(withTitle:"删除")
        button.hasDestructiveAction=true
        a.beginSheetModal(for:window){result in completionHandler(result == .alertSecondButtonReturn)}
    }
    func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage message:String, initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping()->Void){
        let a=NSAlert()
        a.messageText=message
        a.beginSheetModal(for:window){_ in completionHandler()}
    }
    // Leave the window visible while the user decides what to do with a draft.
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        guard web != nil, lastData != nil, window != nil else { return .terminateNow }
        // Fence the last input event before quitting, even when Cmd-Q follows a keystroke.
        let snapshot = """
        document.querySelector('dialog[data-unsaved]') && !window.confirm('随手记尚未保存，确定放弃并退出吗？')
          ? false : (window.localSnapshot ? window.localSnapshot() : null)
        """
        web.evaluateJavaScript(snapshot){[weak self] value,_ in
            guard let self=self else {sender.reply(toApplicationShouldTerminate:true);return}
            if value as? Bool == false {sender.reply(toApplicationShouldTerminate:false);return}
            do {
                if let json=value as? String {
                    let data=Data(json.utf8)
                    if data != self.lastData || self.dirty {try self.journal.write(data)}
                } else if self.dirty {throw CocoaError(.fileWriteUnknown)}
                sender.reply(toApplicationShouldTerminate:true)
            } catch {
                let alert=NSAlert()
                alert.messageText="刚才的修改尚未保存"
                alert.informativeText=error.localizedDescription
                alert.addButton(withTitle:"返回我的日历")
                alert.addButton(withTitle:"放弃修改并退出")
                let leave=alert.runModal() == .alertSecondButtonReturn
                if !leave {self.window.makeKeyAndOrderFront(nil)}
                sender.reply(toApplicationShouldTerminate:leave)
            }
        }
        return .terminateLater
    }
    func installMenu(){
        let main=NSMenu()
        func section(_ title:String)->NSMenu {
            let item=main.addItem(withTitle:title,action:nil,keyEquivalent:"")
            let sub=NSMenu(title:title);item.submenu=sub;return sub
        }
        func add(_ m:NSMenu,_ label:String,_ sel:Selector,_ key:String,_ target:AnyObject?=nil) {
            let item=m.addItem(withTitle:label,action:sel,keyEquivalent:key)
            item.target=target
        }
        let app=section("我的日历")
        add(app,"关于我的日历",#selector(NSApplication.orderFrontStandardAboutPanel(_:)),"")
        app.addItem(.separator())
        add(app,"隐藏我的日历",#selector(NSApplication.hide(_:)),"h")
        add(app,"退出我的日历",#selector(NSApplication.terminate(_:)),"q")
        let file=section("文件")
        for (label,command,key) in [("随手记","thought","i"),("记日程","new","n"),("日程","events","f"),("今天","today","t"),("收藏","favorites","g"),("放假安排","holidays","j")]{
            let item=file.addItem(withTitle:label,action:#selector(run(_:)),keyEquivalent:key)
            item.target=self;item.representedObject=command
        }
        file.addItem(.separator())
        add(file,"导出本地备份…",#selector(backup),"s",self)
        add(file,"在访达中显示数据文件",#selector(reveal),"",self)
        file.addItem(.separator())
        add(file,"关闭窗口",#selector(NSWindow.performClose(_:)),"w")
        let edit=section("编辑")
        for (name,action,key) in [("撤销","undo:","z"),("重做","redo:","Z"),("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            add(edit,name,NSSelectorFromString(action),key)
        }
        let win=section("窗口")
        add(win,"最小化",#selector(NSWindow.performMiniaturize(_:)),"m")
        add(win,"缩放",#selector(NSWindow.performZoom(_:)),"")
        NSApp.windowsMenu=win
        NSApp.mainMenu=main
    }
    @objc func run(_ sender:NSMenuItem) {
        guard let c=sender.representedObject as? String else{return}
        web.evaluateJavaScript("window.calendarCommand('\(c)')",completionHandler:nil)
    }
    @objc func reveal(){NSWorkspace.shared.activateFileViewerSelecting([journal.url])}
    @objc func backup(){
        let panel=NSSavePanel()
        panel.allowedContentTypes=[UTType.json]
        let f=DateFormatter();f.dateFormat="yyyy-MM-dd"
        panel.nameFieldStringValue="我的日历-"+f.string(from:Date())+".json"
        panel.beginSheetModal(for:window){[weak self] result in
            guard let self=self,result == .OK,let url=panel.url else{return}
            do {try self.journal.read().write(to:url,options:.atomic)}
            catch {NSAlert(error:error).runModal()}
        }
    }
}
let delegate=AppDelegate()
let app=NSApplication.shared
app.delegate=delegate
app.run()
