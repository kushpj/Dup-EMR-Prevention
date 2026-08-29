import Foundation

/// In-memory stand-in for a backend Master Patient Index (MPI) and
/// scheduling system. Resets on every app launch. A real implementation
/// would replace this with API calls into the EMR/scheduling backend.
final class MockDataStore {
    static let shared = MockDataStore()

    private(set) var patients: [Patient]
    private(set) var appointments: [Appointment]

    private init() {
        func date(_ isoDate: String) -> Date {
            let formatter = DateFormatter()
            formatter.dateFormat = "yyyy-MM-dd"
            formatter.timeZone = TimeZone(identifier: "UTC")
            return formatter.date(from: isoDate) ?? Date()
        }

        // "Maria Garcia" and "Maria García" are the same real person with
        // two separate charts already on file — a duplicate that a naive
        // exact-match lookup by name won't catch, but the fuzzy duplicate
        // check surfaces once her identity is confirmed at check-in.
        let mariaPrimary = Patient(
            id: UUID(), firstName: "Maria", lastName: "Garcia",
            dateOfBirth: date("1988-04-12"), mrn: "MRN-100234",
            phone: "555-201-8834"
        )
        let mariaDuplicateChart = Patient(
            id: UUID(), firstName: "Maria", lastName: "García",
            dateOfBirth: date("1988-04-12"), mrn: "MRN-104871",
            phone: "555-201-8834"
        )
        let james = Patient(
            id: UUID(), firstName: "James", lastName: "Whitfield",
            dateOfBirth: date("1975-11-02"), mrn: "MRN-100987",
            phone: "555-330-1120"
        )
        let alicia = Patient(
            id: UUID(), firstName: "Alicia", lastName: "Nguyen",
            dateOfBirth: date("1996-07-19"), mrn: "MRN-101772",
            phone: "555-777-4482"
        )

        patients = [mariaPrimary, mariaDuplicateChart, james, alicia]

        let now = Date()
        appointments = [
            Appointment(
                id: UUID(), patientId: mariaPrimary.id, provider: "Dr. Patel",
                department: "Family Medicine",
                startTime: Calendar.current.date(byAdding: .hour, value: 2, to: now) ?? now,
                location: "Clinic A - Room 3", status: .upcoming
            ),
            Appointment(
                id: UUID(), patientId: james.id, provider: "Dr. Chen",
                department: "Cardiology",
                startTime: Calendar.current.date(byAdding: .hour, value: 4, to: now) ?? now,
                location: "Clinic B - Room 1", status: .upcoming
            ),
            Appointment(
                id: UUID(), patientId: alicia.id, provider: "Dr. Osei",
                department: "Dermatology",
                startTime: Calendar.current.date(byAdding: .day, value: 1, to: now) ?? now,
                location: "Clinic A - Room 7", status: .upcoming
            )
        ]
    }

    func updateReferencePhoto(_ data: Data, for patientId: UUID) {
        guard let index = patients.firstIndex(where: { $0.id == patientId }) else { return }
        patients[index].referencePhotoData = data
    }

    func updateAppointmentStatus(_ status: AppointmentStatus, for appointmentId: UUID) {
        guard let index = appointments.firstIndex(where: { $0.id == appointmentId }) else { return }
        appointments[index].status = status
    }
}
