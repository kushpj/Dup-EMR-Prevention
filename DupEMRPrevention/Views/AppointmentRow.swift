import SwiftUI

struct AppointmentRow: View {
    let appointment: Appointment

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(appointment.provider)
                .font(.headline)
            Text(appointment.department)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            Text("\(appointment.startTime.formatted(date: .abbreviated, time: .shortened))")
                .font(.caption)
            Text(appointment.location)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }
}
