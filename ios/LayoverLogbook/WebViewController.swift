import UIKit
import WebKit
import CoreLocation
import AuthenticationServices
import LocalAuthentication

/// Layover Logbook for iPhone.
/// Shows the live app full screen so crew always have the latest version, and adds what a
/// website can't do on its own: location for "near me", camera and photos for the crew feed,
/// saving and sharing files (calendar, Excel, backups), pull to refresh, and an offline screen.
final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate,
                               WKScriptMessageHandler, ASWebAuthenticationPresentationContextProviding {

    private let sites = [
        URL(string: "https://layoverlogbook.com/app.html")!,
        URL(string: "https://layoverlogbook.github.io/app.html")!,
    ]
    /// Our own pages stay inside the app; everything else opens in Safari.
    private let ourHosts: Set<String> = [
        "layoverlogbook.com", "www.layoverlogbook.com", "layoverlogbook.github.io", "karawene112.github.io",
    ]

    private var web: WKWebView!
    private var siteIndex = 0
    private let location = CLLocationManager()
    private var downloads: [WKDownload: URL] = [:]
    private var signIn: ASWebAuthenticationSession?
    private let ink = UIColor(red: 0x13 / 255, green: 0x23 / 255, blue: 0x3F / 255, alpha: 1)

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()          // keeps sign-in and the offline copy between launches
        config.allowsInlineMediaPlayback = true       // crew feed videos play in the post
        config.mediaTypesRequiringUserActionForPlayback = []
        config.limitsNavigationsToAppBoundDomains = true   // turns on offline mode (service worker) for our domains
        // Lets the web app know it runs in the App Store app (hides Paddle checkout, as Apple requires).
        config.userContentController.add(self, name: "layover")
        config.applicationNameForUserAgent = "Mobile/15E148 Safari/604.1 LayoverLogbookiOS/1.0"

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        web.backgroundColor = ink
        web.scrollView.backgroundColor = ink
        web.scrollView.contentInsetAdjustmentBehavior = .never   // the page handles the notch itself (viewport-fit=cover)
        if #available(iOS 16.4, *) { web.isInspectable = false }

        let refresh = UIRefreshControl()
        refresh.tintColor = .white
        refresh.addTarget(self, action: #selector(pullToRefresh(_:)), for: .valueChanged)
        web.scrollView.refreshControl = refresh

        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        web.load(URLRequest(url: sites[0]))
    }

    func open(_ url: URL) {
        if isOurs(url) { web.load(URLRequest(url: url)) } else { UIApplication.shared.open(url) }
    }

    @objc private func pullToRefresh(_ sender: UIRefreshControl) {
        web.reload()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { sender.endRefreshing() }
    }

    private func isOurs(_ url: URL) -> Bool {
        guard let host = url.host?.lowercased() else { return false }
        return ourHosts.contains(host)
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload { return decisionHandler(.download) }
        switch url.scheme?.lowercased() {
        case "about", "blob", "data", "file":
            return decisionHandler(.allow)
        case "http", "https":
            // Google and Apple don't allow sign-in inside a web view: use Apple's secure sign-in sheet.
            if isSignIn(url) {
                startSignIn(url)
                return decisionHandler(.cancel)
            }
            // Only the main page is restricted; images, maps and data from other sites load as usual.
            if action.targetFrame?.isMainFrame == false || isOurs(url) { return decisionHandler(.allow) }
            UIApplication.shared.open(url)
            return decisionHandler(.cancel)
        default:   // mailto:, tel:, maps: and other apps
            UIApplication.shared.open(url)
            return decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        loadFailed(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        loadFailed(error)
    }

    private func loadFailed(_ error: Error) {
        let e = error as NSError
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled { return }
        if e.domain == "WebKitErrorDomain" && e.code == 102 { return }   // frame load interrupted by a download
        siteIndex += 1
        if siteIndex < sites.count {
            web.load(URLRequest(url: sites[siteIndex]))
        } else if let offline = Bundle.main.url(forResource: "offline", withExtension: "html") {
            siteIndex = 0
            web.loadFileURL(offline, allowingReadAccessTo: offline.deletingLastPathComponent())
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: Sign in with Google or Apple

    private func isSignIn(_ url: URL) -> Bool {
        (url.host?.hasSuffix(".supabase.co") ?? false) && url.path.hasPrefix("/auth/v1/authorize")
    }

    private func startSignIn(_ url: URL) {
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "layoverlogbook") { [weak self] callback, error in
            guard let self = self else { return }
            self.signIn = nil
            guard error == nil, let callback = callback else { return }   // cancelled: stay on the sign-in screen
            // layoverlogbook://auth#access_token=... -> the app page reads the tokens like an email link
            var parts = URLComponents(url: self.sites[0], resolvingAgainstBaseURL: false)!
            parts.queryItems = [URLQueryItem(name: "signin", value: String(Int(Date().timeIntervalSince1970)))]
            let got = URLComponents(url: callback, resolvingAgainstBaseURL: false)
            parts.percentEncodedFragment = got?.percentEncodedFragment ?? got?.percentEncodedQuery   // tokens, or ?error=...
            if let back = parts.url { DispatchQueue.main.async { self.web.load(URLRequest(url: back)) } }
        }
        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false
        signIn = session
        session.start()
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        view.window ?? ASPresentationAnchor()
    }

    // MARK: Links that open a new window (target=_blank)

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { open(url) }
        return nil
    }

    // MARK: alert(), confirm() and prompt() from the web app

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        a.addTextField { $0.text = defaultText }
        a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text) })
        present(a, animated: true)
    }

    // MARK: Camera and microphone for crew feed photos and videos

    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(ourHosts.contains(origin.host.lowercased()) ? .prompt : .deny)
    }

    // MARK: Downloads: calendar files, Excel exports and backups go to the share sheet

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let name = suggestedFilename.isEmpty ? "layover-logbook" : suggestedFilename
        let dest = dir.appendingPathComponent(name)
        downloads[download] = dest
        completionHandler(dest)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = downloads.removeValue(forKey: download) else { return }
        let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        share.popoverPresentationController?.sourceView = view
        share.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(share, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloads.removeValue(forKey: download)
    }

    // MARK: Messages from the web app (window.webkit.messageHandlers.layover)

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let host = message.frameInfo.securityOrigin.host.lowercased()
        guard ourHosts.contains(host), let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "share":
            let text = [body["text"] as? String, body["url"] as? String].compactMap { $0 }.joined(separator: " ")
            guard !text.isEmpty else { return }
            let share = UIActivityViewController(activityItems: [text], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = view
            present(share, animated: true)
        case "savePhoto":
            // Save to phone: the roster picture goes straight into Photos
            guard let b64 = body["data"] as? String, let data = Data(base64Encoded: b64), let img = UIImage(data: data) else { return }
            UIImageWriteToSavedPhotosAlbum(img, nil, nil, nil)
        case "bioAvail":
            // Which biometrics this iPhone has set up, so the app can offer "Unlock with Face ID"
            let ctx = LAContext()
            var kind = ""
            if ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) {
                switch ctx.biometryType {
                case .faceID: kind = "face"
                case .touchID: kind = "touch"
                default: if #available(iOS 17.0, *), ctx.biometryType == .opticID { kind = "optic" }
                }
            }
            answerBio(body["id"] as? String, kind)
        case "bioCheck":
            // Face ID / Touch ID, with the iPhone passcode as a fallback. Nothing biometric reaches the app.
            let ctx = LAContext()
            ctx.localizedFallbackTitle = "Use Passcode"
            let reason = (body["reason"] as? String) ?? "Unlock Layover Logbook"
            ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { [weak self] ok, _ in
                DispatchQueue.main.async { self?.answerBio(body["id"] as? String, ok ? "ok" : "") }
            }
        case "location":
            // Ask once for "While using the app", so "near me" suggestions work on layovers.
            if location.authorizationStatus == .notDetermined { location.requestWhenInUseAuthorization() }
        default:
            break
        }
    }

    private func answerBio(_ id: String?, _ answer: String) {
        guard let id = id, id.range(of: "^[A-Za-z0-9]+$", options: .regularExpression) != nil else { return }
        web.evaluateJavaScript("window.layoverBio && window.layoverBio('\(id)', '\(answer)')", completionHandler: nil)
    }
}
