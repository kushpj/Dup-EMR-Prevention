import SwiftUI

struct CheckInStatusView: View {
    @ObservedObject var viewModel: CheckInViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            switch viewModel.appointment.status {
            case .confirmed:
                Label("Checked in — identity confirmed", systemImage: "checkmark.seal.fill")
                    .foregroundStyle(.green)
            case .pendingStaffReview:
                Label("Photo sent — pending front desk review", systemImage: "clock.fill")
                    .foregroundStyle(.orange)
            case .upcoming:
                EmptyView()
            }

            if !viewModel.duplicates.isEmpty {
                Divider()
                Text("Possible existing record(s) found")
                    .font(.headline)
                Text("Front desk staff should review before creating a new chart.")
                    .font(.caption)
                    .foregroundStyle(.secondary)

                ForEach(viewModel.duplicates) { match in
                    DuplicateMatchRow(match: match)
                }
            }
        }
        .padding(.vertical, 4)
    }
}

struct DuplicateMatchRow: View {
    let match: DuplicateMatch

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(match.candidate.fullName)
                    .font(.subheadline)
                    .bold()
                Spacer()
                Text("\(Int(match.confidence * 100))% match")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Text("MRN \(match.candidate.mrn)")
                .font(.caption2)
                .foregroundStyle(.secondary)
            ForEach(match.reasons, id: \.self) { reason in
                Text("• \(reason)")
                    .font(.caption2)
            }
        }
        .padding(8)
        .background(Color.orange.opacity(0.12))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }
}
