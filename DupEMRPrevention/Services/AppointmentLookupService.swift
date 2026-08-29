import Foundation

protocol AppointmentLookupService {
    func findAppointments(lastName: String, dateOfBirth: Date) -> [Appointment]
    func patient(for id: UUID) -> Patient?
}

/// Mock implementation backed by `MockDataStore`. A production
/// implementation would call the scheduling/EMR backend instead.
final class MockAppointmentLookupService: AppointmentLookupService {
    private let store = MockDataStore.shared

    func findAppointments(lastName: String, dateOfBirth: Date) -> [Appointment] {
        let calendar = Calendar.current
        let matchingPatientIds = Set(
            store.patients
                .filter {
                    $0.lastName.localizedCaseInsensitiveCompare(lastName) == .orderedSame &&
                    calendar.isDate($0.dateOfBirth, inSameDayAs: dateOfBirth)
                }
                .map(\.id)
        )

        return store.appointments
            .filter { matchingPatientIds.contains($0.patientId) && $0.status == .upcoming }
            .sorted { $0.startTime < $1.startTime }
    }

    func patient(for id: UUID) -> Patient? {
        store.patients.first { $0.id == id }
    }
}
