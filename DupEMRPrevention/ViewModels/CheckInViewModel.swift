import Foundation
import UIKit

@MainActor
final class CheckInViewModel: ObservableObject {
    @Published var appointment: Appointment
    @Published var patient: Patient
    @Published var duplicates: [DuplicateMatch] = []
    @Published var isProcessing = false
    @Published var errorMessage: String?
    @Published var isComplete = false

    private let store = MockDataStore.shared
    private let faceService = FaceVerificationService()
    private let duplicateService: DuplicateMatchService = RuleBasedDuplicateMatchService()

    init(appointment: Appointment, patient: Patient) {
        self.appointment = appointment
        self.patient = patient
    }

    /// Simulates the reference photo an EMR would already have on file
    /// from a prior visit's registration/enrollment step.
    func registerReferencePhoto(_ image: UIImage) {
        guard let data = image.jpegData(compressionQuality: 0.9) else { return }
        store.updateReferencePhoto(data, for: patient.id)
        patient.referencePhotoData = data
    }

    func confirmWithFace(capturedImage: UIImage) async {
        guard let referenceData = patient.referencePhotoData,
              let referenceImage = UIImage(data: referenceData) else {
            errorMessage = "No reference photo on file yet. Please capture one first."
            return
        }

        errorMessage = nil
        isProcessing = true
        defer { isProcessing = false }

        do {
            let result = try await faceService.verify(capturedImage: capturedImage, referenceImage: referenceImage)
            if result.isMatch {
                completeCheckIn(status: .confirmed)
            } else {
                let percent = Int(result.similarity * 100)
                errorMessage = "We couldn't confirm your identity from that photo (similarity \(percent)%). "
                    + "Try again with better lighting, or text a photo to the front desk instead."
            }
        } catch FaceVerificationError.noFaceDetected {
            errorMessage = "We couldn't find a face in that photo. Please try again."
        } catch {
            errorMessage = "We couldn't process that photo. Try again or use the text-photo option."
        }
    }

    func markSentForReview() {
        completeCheckIn(status: .pendingStaffReview)
    }

    private func completeCheckIn(status: AppointmentStatus) {
        store.updateAppointmentStatus(status, for: appointment.id)
        appointment.status = status
        duplicates = duplicateService.findPotentialDuplicates(of: patient)
        isComplete = true
    }
}
