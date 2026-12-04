import SwiftUI
import WidgetKit

private struct Verse: Decodable {
    let reference: String
    let text: String
}

private struct Edition: Decodable {
    let name: String
    let verses: [Verse]
}

private struct Reading: TimelineEntry {
    let date: Date
    let verse: Verse
    let edition: String
}

private struct Readings: TimelineProvider {
    static let editions: [String: Edition] = {
        guard let url = Bundle.main.url(forResource: "verses", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let editions = try? JSONDecoder().decode([String: Edition].self, from: data)
        else { return [:] }
        return editions
    }()

    private func selectedEdition() -> Edition {
        let appID = String((Bundle.main.bundleIdentifier ?? "").dropLast(".DailyVerse".count))
        let preferences = UserDefaults(suiteName: "group." + appID + ".dailyverse")
        if let key = preferences?.string(forKey: "edition"), let edition = Self.editions[key] {
            return edition
        }
        let language = Locale.current.language.languageCode?.identifier ?? "en"
        let fallback = ["pt": "blivre", "es": "rv1909", "ru": "synodal"][language] ?? "web"
        return Self.editions[fallback] ?? Edition(name: "World English Bible", verses: [
            Verse(reference: "Proverbs 16:3", text: "Commit your deeds to the LORD, and your plans shall succeed.")
        ])
    }

    private func readings(from now: Date, count: Int) -> [Reading] {
        let edition = selectedEdition()
        let verses = edition.verses
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let today = calendar.startOfDay(for: now)
        return (0..<count).compactMap { offset in
            guard let day = calendar.date(byAdding: .day, value: offset, to: today),
                  let ordinal = calendar.ordinality(of: .day, in: .era, for: day),
                  !verses.isEmpty else { return nil }
            return Reading(date: offset == 0 ? now : day, verse: verses[ordinal % verses.count], edition: edition.name)
        }
    }

    func placeholder(in context: Context) -> Reading {
        readings(from: Date(), count: 1)[0]
    }

    func getSnapshot(in context: Context, completion: @escaping (Reading) -> Void) {
        completion(placeholder(in: context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Reading>) -> Void) {
        completion(Timeline(entries: readings(from: Date(), count: 8), policy: .atEnd))
    }
}

// A quiet sanctuary arch gives the verse depth without a heavy image download.
private struct SanctuaryArch: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.minY + rect.width / 2))
        path.addQuadCurve(to: CGPoint(x: rect.midX, y: rect.minY),
                          control: CGPoint(x: rect.minX, y: rect.minY + rect.width * 0.16))
        path.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.minY + rect.width / 2),
                          control: CGPoint(x: rect.maxX, y: rect.minY + rect.width * 0.16))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        return path
    }
}

private struct VerseView: View {
    let entry: Reading
    @Environment(\.widgetFamily) var family
    private let gold = Color(red: 0.85, green: 0.73, blue: 0.45)
    private let ivory = Color(red: 0.96, green: 0.92, blue: 0.85)
    private var small: Bool { family == .systemSmall }

    var body: some View {
        VStack(alignment: .leading, spacing: small ? 7 : 9) {
            HStack(spacing: 6) {
                Image("GraceGatherLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: small ? 21 : 24, height: small ? 21 : 24)
                    .accessibilityHidden(true)
                Text(verbatim: "Grace & Gather")
                    .font(.system(size: small ? 10 : 11, weight: .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                if !small {
                    Text(entry.date, format: .dateTime.month(.abbreviated).day())
                        .font(.system(size: 10))
                        .foregroundStyle(ivory.opacity(0.65))
                }
            }
            .foregroundStyle(gold)
            Text(entry.verse.text)
                .font(.system(size: small ? (entry.verse.text.count > 65 ? 13 : 16) : 19, weight: .regular, design: .serif))
                .foregroundStyle(ivory)
                .lineSpacing(2)
                .lineLimit(small ? 6 : 4)
                .minimumScaleFactor(0.72)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                .layoutPriority(1)
            Spacer(minLength: 0)
            HStack(alignment: .bottom, spacing: 8) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(entry.verse.reference)
                        .font(.system(size: small ? 11 : 12, weight: .semibold))
                        .foregroundStyle(gold)
                    if !small {
                        Text(entry.edition)
                            .font(.system(size: 9))
                            .foregroundStyle(ivory.opacity(0.58))
                            .lineLimit(1)
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: "arrow.up.right")
                    .font(.system(size: 11, weight: .medium))
                    .foregroundStyle(gold.opacity(0.8))
                    .accessibilityHidden(true)
            }
        }
        // In addition to WidgetKit's margins, keep the verse away from the arch
        // and rounded edges. Let Text shrink within the remaining height.
        .padding(.horizontal, small ? 4 : 8)
        .padding(.vertical, small ? 4 : 6)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .containerBackground(for: .widget) {
            ZStack(alignment: .trailing) {
                LinearGradient(colors: [Color(red: 0.23, green: 0.17, blue: 0.11),
                                        Color(red: 0.106, green: 0.086, blue: 0.071)],
                               startPoint: .topLeading, endPoint: .bottomTrailing)
                GeometryReader { geometry in
                    ZStack {
                        RadialGradient(colors: [gold.opacity(0.17), .clear],
                                       center: .topTrailing, startRadius: 0, endRadius: geometry.size.width * 0.8)
                        ForEach(0..<3) { index in
                            SanctuaryArch()
                                .stroke(gold.opacity(0.10 - Double(index) * 0.02), lineWidth: 1)
                                .frame(width: geometry.size.width * 0.56 + CGFloat(index) * 28,
                                       height: geometry.size.height * 1.1 + CGFloat(index) * 25)
                                .position(x: geometry.size.width * 0.91, y: geometry.size.height * 0.69)
                        }
                    }
                }
                .clipped()
            }
            .accessibilityHidden(true)
        }
        .accessibilityElement(children: .combine)
        .widgetURL(URL(string: "awaychurch:///"))
    }
}

@main
struct DailyVerseWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DailyVerse", provider: Readings()) { entry in
            VerseView(entry: entry)
        }
        .configurationDisplayName("Daily verse")
        .description("Read today’s verse and tap to enter the church.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
