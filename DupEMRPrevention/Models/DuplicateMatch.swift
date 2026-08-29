import Foundation

/// A candidate existing chart that may represent the same real-world
/// patient as the one currently checking in.
struct DuplicateMatch: Identifiable, Hashable {
    let id = UUID()
    let candidate: Patient
    /// 0 (unrelated) ... 1 (near certain same person).
    let confidence: Double
    let reasons: [String]
}
