import MessageUI
import SwiftUI
import UIKit

/// Wraps `MFMessageComposeViewController` so a patient can text a check-in
/// photo to the front desk. The user still has to tap Send in the native
/// Messages compose sheet — this app never sends anything silently.
struct MessageComposerView: UIViewControllerRepresentable {
    let recipients: [String]
    let body: String
    let attachment: UIImage
    let onFinish: (MessageComposeResult) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onFinish: onFinish)
    }

    func makeUIViewController(context: Context) -> MFMessageComposeViewController {
        let controller = MFMessageComposeViewController()
        controller.recipients = recipients
        controller.body = body
        if MFMessageComposeViewController.canSendAttachments(),
           let jpegData = attachment.jpegData(compressionQuality: 0.8) {
            controller.addAttachmentData(jpegData, typeIdentifier: "public.jpeg", filename: "checkin-photo.jpg")
        }
        controller.messageComposeDelegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ uiViewController: MFMessageComposeViewController, context: Context) {}

    final class Coordinator: NSObject, MFMessageComposeViewControllerDelegate {
        let onFinish: (MessageComposeResult) -> Void

        init(onFinish: @escaping (MessageComposeResult) -> Void) {
            self.onFinish = onFinish
        }

        func messageComposeViewController(
            _ controller: MFMessageComposeViewController,
            didFinishWith result: MessageComposeResult
        ) {
            controller.dismiss(animated: true) { [onFinish] in
                onFinish(result)
            }
        }
    }
}
