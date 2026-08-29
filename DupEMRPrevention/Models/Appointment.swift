import Foundation

enum AppointmentStatus: String, Codable {
    case upcoming
    case pendingStaffReview
    case confirmed
}

struct Appointment: Identifiable, Codable, Hashable {
    let id: UUID
    var patientId: UUID
    var provider: String
    var department: String
    var startTime: Date
    var location: String
    var status: AppointmentStatus
}
