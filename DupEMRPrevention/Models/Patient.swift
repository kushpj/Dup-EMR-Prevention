import Foundation

struct Patient: Identifiable, Codable, Hashable {
    let id: UUID
    var firstName: String
    var lastName: String
    var dateOfBirth: Date
    var mrn: String
    var phone: String

    /// Reference photo captured on a prior visit, used as the baseline for
    /// on-device face comparison. `nil` means this patient has not yet
    /// registered a reference photo (simulates "first visit" enrollment).
    var referencePhotoData: Data?

    var fullName: String { "\(firstName) \(lastName)" }
}
