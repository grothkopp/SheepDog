import SwiftUI
import WebKit
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        GameViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

final class GameViewController: CAPBridgeViewController {
    private var loading: NSKeyValueObservation?

    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuration = super.webViewConfiguration(for: instanceConfiguration)
        // On the web the game asks for fullscreen when a level starts. Here WebKit would pull the web view
        // out of this controller to do that, and UIKit ends the app. The app fills the screen anyway.
        configuration.preferences.isElementFullscreenEnabled = false
        return configuration
    }

    /// Runs before the page is loaded.
    override func capacitorDidLoad() {
        guard let webView else { return }
        // The game picks its first graphics quality by the model, see src/device.js.
        tell(webView, "window.sheepdogModel = '\(Self.model)'")
        #if DEBUG
        // For measuring on a phone: a script passed at launch as -inject '...'
        if let script = UserDefaults.standard.string(forKey: "inject") { tell(webView, script) }
        #endif
        // Keep the picture of the launch screen until the page shows the same one, instead of an empty web view.
        let picture = UIImageView(image: UIImage(named: "Splash"))
        picture.contentMode = .scaleAspectFill
        picture.clipsToBounds = true
        picture.frame = webView.bounds
        picture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.addSubview(picture)
        loading = webView.observe(\.estimatedProgress) { [weak self] webView, _ in
            guard webView.estimatedProgress >= 1 else { return }
            self?.loading = nil
            UIView.animate(withDuration: 0.3, delay: 0.1) { picture.alpha = 0 } completion: { _ in picture.removeFromSuperview() }
        }
    }

    private func tell(_ webView: WKWebView, _ script: String) {
        webView.configuration.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    /// Like "iPhone17,2".
    private static var model: String {
        if let simulated = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] { return simulated }
        var info = utsname()
        uname(&info)
        return withUnsafeBytes(of: &info.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
    }
}
