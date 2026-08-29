import SwiftUI

struct UnavailableMessagingView: View {
    let onDismiss: () -> Void

    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "message.badge.filled.fill")
                .font(.largeTitle)
            Text("Text messaging isn't available on this device.")
                .font(.headline)
                .multilineTextAlignment(.center)
            Text("This is expected on the iOS Simulator. On a real iPhone with iMessage/SMS enabled, this opens Messages pre-filled with the check-in photo and appointment details for the front desk to review.")
                .font(.caption)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button("Dismiss", action: onDismiss)
                .buttonStyle(.borderedProminent)
        }
        .padding()
    }
}
