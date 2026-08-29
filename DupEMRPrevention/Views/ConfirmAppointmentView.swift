import MessageUI
import SwiftUI
import UIKit

struct ConfirmAppointmentView: View {
    @StateObject var viewModel: CheckInViewModel
    @State private var activeSheet: ActiveSheet?

    private enum ActiveSheet: Identifiable {
        case registerReference
        case faceCapture
        case textPhotoCapture
        case messageComposer(UIImage)

        var id: String {
            switch self {
            case .registerReference: return "registerReference"
            case .faceCapture: return "faceCapture"
            case .textPhotoCapture: return "textPhotoCapture"
            case .messageComposer: return "messageComposer"
            }
        }
    }

    var body: some View {
        Form {
            Section("Appointment") {
                AppointmentRow(appointment: viewModel.appointment)
            }

            Section("Patient") {
                Text(viewModel.patient.fullName)
                Text("MRN \(viewModel.patient.mrn)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            if viewModel.isComplete {
                Section {
                    CheckInStatusView(viewModel: viewModel)
                }
            } else {
                Section("Confirm it's you") {
                    Button {
                        if viewModel.patient.referencePhotoData == nil {
                            activeSheet = .registerReference
                        } else {
                            activeSheet = .faceCapture
                        }
                    } label: {
                        Label("Confirm with Face Recognition", systemImage: "faceid")
                    }

                    Button {
                        activeSheet = .textPhotoCapture
                    } label: {
                        Label("Text a Photo to Front Desk", systemImage: "message")
                    }
                }

                if let error = viewModel.errorMessage {
                    Section {
                        Text(error)
                            .foregroundStyle(.red)
                    }
                }
            }
        }
        .navigationTitle("Confirm Check-In")
        .disabled(viewModel.isProcessing)
        .overlay {
            if viewModel.isProcessing {
                ProgressView("Verifying…")
                    .padding()
                    .background(.thinMaterial)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
            }
        }
        .sheet(item: $activeSheet) { sheet in
            sheetContent(for: sheet)
        }
    }

    @ViewBuilder
    private func sheetContent(for sheet: ActiveSheet) -> some View {
        switch sheet {
        case .registerReference:
            CameraCaptureView(
                onCapture: { image in
                    viewModel.registerReferencePhoto(image)
                    activeSheet = nil
                },
                onCancel: { activeSheet = nil }
            )
            .ignoresSafeArea()
            .overlay(alignment: .top) {
                Text("First visit: capture a reference photo for your chart")
                    .font(.footnote)
                    .padding(8)
                    .background(.thinMaterial)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                    .padding(.top, 40)
            }

        case .faceCapture:
            CameraCaptureView(
                onCapture: { image in
                    activeSheet = nil
                    Task { await viewModel.confirmWithFace(capturedImage: image) }
                },
                onCancel: { activeSheet = nil }
            )
            .ignoresSafeArea()

        case .textPhotoCapture:
            CameraCaptureView(
                onCapture: { image in
                    activeSheet = .messageComposer(image)
                },
                onCancel: { activeSheet = nil }
            )
            .ignoresSafeArea()

        case .messageComposer(let image):
            if MFMessageComposeViewController.canSendText() {
                MessageComposerView(
                    recipients: ["5551234567"],
                    body: messageBody,
                    attachment: image,
                    onFinish: { result in
                        activeSheet = nil
                        if result == .sent {
                            viewModel.markSentForReview()
                        }
                    }
                )
                .ignoresSafeArea()
            } else {
                UnavailableMessagingView {
                    activeSheet = nil
                }
            }
        }
    }

    private var messageBody: String {
        "Check-in photo for \(viewModel.patient.fullName), MRN \(viewModel.patient.mrn), "
            + "appointment with \(viewModel.appointment.provider) at "
            + viewModel.appointment.startTime.formatted(date: .abbreviated, time: .shortened) + "."
    }
}
