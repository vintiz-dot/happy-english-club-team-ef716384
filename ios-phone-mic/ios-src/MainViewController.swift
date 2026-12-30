// Capacitor registers plugins that live inside the app (not in an npm
// package) only when told to: this view controller does it. Main.storyboard's
// view controller must use this class (scripts/setup-ios.sh sets it).

import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(HecPhoneMicPlugin())
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        // Hue-tinted Ivory paper (#F7F2E9) in light mode and deep ink (#0A111E) in dark mode
        // so launch, rotation, and overscroll never flash pure white or dead black.
        let paper = UIColor { trait in
            if trait.userInterfaceStyle == .dark {
                return UIColor(red: 10.0 / 255.0, green: 17.0 / 255.0, blue: 30.0 / 255.0, alpha: 1.0)
            }
            return UIColor(red: 247.0 / 255.0, green: 242.0 / 255.0, blue: 233.0 / 255.0, alpha: 1.0)
        }
        view.backgroundColor = paper
        view.layer.allowsGroupOpacity = true
        webView?.isOpaque = true
        webView?.backgroundColor = paper
        webView?.layer.allowsGroupOpacity = true
        webView?.scrollView.backgroundColor = paper
        webView?.scrollView.alwaysBounceHorizontal = false
        webView?.scrollView.showsHorizontalScrollIndicator = false
    }
}
