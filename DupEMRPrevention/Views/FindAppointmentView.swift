import SwiftUI

struct FindAppointmentView: View {
    @State private var lastName: String = ""
    @State private var dateOfBirth: Date = Calendar.current.date(byAdding: .year, value: -30, to: Date()) ?? Date()
    @State private var results: [Appointment] = []
    @State private var hasSearched = false

    private let lookupService: AppointmentLookupService = MockAppointmentLookupService()

    var body: some View {
        NavigationStack {
            Form {
                Section("Find your appointment") {
                    TextField("Last name", text: $lastName)
                        .textInputAutocapitalization(.words)
                        .autocorrectionDisabled()
                    DatePicker("Date of birth", selection: $dateOfBirth, displayedComponents: .date)
                }

                Section {
                    Button("Find Appointment") {
                        results = lookupService.findAppointments(lastName: lastName, dateOfBirth: dateOfBirth)
                        hasSearched = true
                    }
                    .disabled(lastName.trimmingCharacters(in: .whitespaces).isEmpty)
                }

                if hasSearched {
                    Section("Results") {
                        if results.isEmpty {
                            Text("No upcoming appointments found. Please check your details or contact the front desk.")
                                .foregroundStyle(.secondary)
                        } else {
                            ForEach(results) { appointment in
                                NavigationLink(value: appointment) {
                                    AppointmentRow(appointment: appointment)
                                }
                            }
                        }
                    }
                }

                Section {
                    Text("Demo tip: try last name \"Garcia\", any date of birth in April 1988, to see the flow, including how a duplicate chart under \"García\" gets surfaced after check-in.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Check In")
            .navigationDestination(for: Appointment.self) { appointment in
                if let patient = lookupService.patient(for: appointment.patientId) {
                    ConfirmAppointmentView(viewModel: CheckInViewModel(appointment: appointment, patient: patient))
                }
            }
        }
    }
}

#Preview {
    FindAppointmentView()
}
