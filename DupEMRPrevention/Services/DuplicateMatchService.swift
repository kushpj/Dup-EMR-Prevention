import Foundation

protocol DuplicateMatchService {
    /// Searches the MPI for other patient records that may represent the
    /// same real-world person as `patient`.
    func findPotentialDuplicates(of patient: Patient) -> [DuplicateMatch]
}

/// Simple deterministic scoring over demographic fields (DOB, name
/// similarity, phone). This is a stand-in for a real Master Patient Index
/// matching engine, which would typically also weigh address, SSN suffix,
/// insurance ID, and probabilistic (e.g. Fellegi-Sunter) matching.
final class RuleBasedDuplicateMatchService: DuplicateMatchService {
    private let store = MockDataStore.shared
    private let confidenceThreshold = 0.5

    func findPotentialDuplicates(of patient: Patient) -> [DuplicateMatch] {
        store.patients
            .filter { $0.id != patient.id }
            .compactMap { candidate in match(patient, candidate) }
            .sorted { $0.confidence > $1.confidence }
    }

    private func match(_ a: Patient, _ b: Patient) -> DuplicateMatch? {
        var confidence = 0.0
        var reasons: [String] = []

        if Calendar.current.isDate(a.dateOfBirth, inSameDayAs: b.dateOfBirth) {
            confidence += 0.4
            reasons.append("Same date of birth")
        }

        let lastNameSimilarity = Self.similarity(a.lastName, b.lastName)
        if lastNameSimilarity > 0.8 {
            confidence += 0.3 * lastNameSimilarity
            reasons.append("Last name is a close match (\"\(a.lastName)\" vs \"\(b.lastName)\")")
        }

        if a.firstName.localizedCaseInsensitiveCompare(b.firstName) == .orderedSame {
            confidence += 0.15
            reasons.append("Same first name")
        }

        if !a.phone.isEmpty, a.phone == b.phone {
            confidence += 0.25
            reasons.append("Same phone number on file")
        }

        guard confidence >= confidenceThreshold else { return nil }
        return DuplicateMatch(candidate: b, confidence: min(confidence, 0.99), reasons: reasons)
    }

    /// Diacritic- and case-insensitive similarity in [0, 1], based on
    /// normalized Levenshtein edit distance.
    private static func similarity(_ a: String, _ b: String) -> Double {
        let normalizedA = normalize(a)
        let normalizedB = normalize(b)
        if normalizedA == normalizedB { return 1.0 }

        let maxLength = max(normalizedA.count, normalizedB.count)
        guard maxLength > 0 else { return 1.0 }

        let distance = levenshteinDistance(normalizedA, normalizedB)
        return 1.0 - (Double(distance) / Double(maxLength))
    }

    private static func normalize(_ string: String) -> String {
        string.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
    }

    private static func levenshteinDistance(_ a: String, _ b: String) -> Int {
        let aChars = Array(a)
        let bChars = Array(b)
        let (m, n) = (aChars.count, bChars.count)
        if m == 0 { return n }
        if n == 0 { return m }

        var previousRow = Array(0...n)
        var currentRow = Array(repeating: 0, count: n + 1)

        for i in 1...m {
            currentRow[0] = i
            for j in 1...n {
                if aChars[i - 1] == bChars[j - 1] {
                    currentRow[j] = previousRow[j - 1]
                } else {
                    currentRow[j] = 1 + min(previousRow[j - 1], previousRow[j], currentRow[j - 1])
                }
            }
            previousRow = currentRow
        }
        return previousRow[n]
    }
}
