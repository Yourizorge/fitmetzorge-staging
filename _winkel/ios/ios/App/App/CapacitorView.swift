import SwiftUI
import Capacitor
import StoreKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FmzBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

// Registreert de eigen plugin FmzWinkel (kopen via de App Store) bij de Capacitor-brug.
// De plugin staat in dit bestand zodat het Xcode-project niet aangepast hoeft te worden.
class FmzBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FmzWinkelPlugin())
    }
}

// FmzWinkel: abonnementen kopen met StoreKit 2. De app (winkel_v1/winkel.js) roept dit aan; de server
// controleert elke aankoop zelf (handtekening van Apple + appAccountToken = koppel-ID van het lid).
@objc(FmzWinkelPlugin)
public class FmzWinkelPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FmzWinkelPlugin"
    public let jsName = "FmzWinkel"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "current", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finishAll", returnType: CAPPluginReturnPromise)
    ]
    private var updates: Task<Void, Never>?

    override public func load() {
        // Verlengingen en goedgekeurde "Vraag om te kopen" komen hier binnen; de server hoort het via Apple's meldingen.
        // Niet meteen afronden: dat doet de app (finish / finishAll) nadat de server de aankoop heeft goedgekeurd.
        updates = Task.detached {
            for await _ in Transaction.updates {}
        }
    }

    deinit { updates?.cancel() }

    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let list = try await Product.products(for: ids)
                call.resolve(["products": list.map { ["id": $0.id, "displayPrice": $0.displayPrice] }])
            } catch {
                call.reject("store_unavailable")
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("productId"),
              let tokenText = call.getString("appAccountToken"),
              let token = UUID(uuidString: tokenText) else {
            call.reject("request_invalid")
            return
        }
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.reject("store_unavailable")
                    return
                }
                let result = try await product.purchase(options: [.appAccountToken(token)])
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        // Afronden gebeurt pas na de servercontrole (finish), anders kan een betaling zoekraken.
                        call.resolve(["jws": verification.jwsRepresentation, "id": String(transaction.id)])
                    case .unverified:
                        call.reject("store_unverified")
                    }
                case .userCancelled:
                    call.resolve(["cancelled": true])
                case .pending:
                    call.resolve(["pending": true])
                @unknown default:
                    call.reject("store_unavailable")
                }
            } catch {
                call.reject("store_unavailable")
            }
        }
    }

    // Aankopen herstellen: alle lopende abonnementen van dit Apple-account (de server kiest wat bij het lid hoort).
    @objc func current(_ call: CAPPluginCall) {
        Task {
            var jws: [String] = []
            for await result in Transaction.currentEntitlements { jws.append(result.jwsRepresentation) }
            call.resolve(["jws": jws])
        }
    }

    // Na goedkeuring door de server: deze aankoop afronden.
    @objc func finish(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let wanted = UInt64(id) else {
            call.reject("request_invalid")
            return
        }
        Task {
            for await result in Transaction.unfinished {
                if case .verified(let transaction) = result, transaction.id == wanted { await transaction.finish() }
            }
            call.resolve()
        }
    }

    // Na een geslaagd herstel bij de server: alle openstaande aankopen afronden.
    @objc func finishAll(_ call: CAPPluginCall) {
        Task {
            for await result in Transaction.unfinished {
                if case .verified(let transaction) = result { await transaction.finish() }
            }
            call.resolve()
        }
    }

    // "Aankoop herstellen": eerst de aankopen van dit Apple-account ophalen (Apple kan om het wachtwoord vragen).
    @objc func sync(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve()
            } catch {
                call.reject("Ophalen van aankopen is afgebroken")
            }
        }
    }

    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor in
            if let scene = UIApplication.shared.connectedScenes.first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene {
                try? await AppStore.showManageSubscriptions(in: scene)
            } else if let url = URL(string: "https://apps.apple.com/account/subscriptions") {
                await UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }
}
