import UIKit
import Capacitor

/// Écran unique du jeu : plein écran, sans barre d'état, gestes système retardés
/// (il faut glisser deux fois depuis un bord, pour ne pas quitter en traçant une piste).
class GameViewController: CAPBridgeViewController {

    override var prefersStatusBarHidden: Bool {
        return true
    }

    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge {
        return [.top, .bottom]
    }

    override func capacitorDidLoad() {
        guard let webView = webView else { return }
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.delaysContentTouches = false
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
    }
}
