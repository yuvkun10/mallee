import FoundationModels
import SwiftUI
import UniformTypeIdentifiers

struct Turn: Identifiable, Codable {
  var id = UUID()
  var prompt: String
  var reply: String
  var rows: [[String]]?
  var flags: [String]?
  var reviewed: Set<Int>?
  var report: String {
    guard let rows, let flags else { return reply }
    return
      ([reply, "Reference | Expected | Received | Variance | Flags | Review"]
      + rows.indices.map { i in
        (rows[i] + [flags[i], reviewed?.contains(i) == true ? "Reviewed" : ""]).joined(
          separator: " | ")
      }).joined(separator: "\n")
  }
}
private struct PaymentReview: View {
  @Binding var turn: Turn
  let rows: [[String]]
  let flags: [String]
  @State private var exceptions = false
  private var pending: Int {
    flags.indices.filter { !flags[$0].isEmpty && turn.reviewed?.contains($0) != true }.count
  }
  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack {
        Text("\(pending) to review").font(.headline)
        Spacer()
        Toggle("Exceptions only", isOn: $exceptions).toggleStyle(.switch)
      }
      ScrollView([.horizontal, .vertical]) {
        Grid(alignment: .trailing, horizontalSpacing: 22, verticalSpacing: 10) {
          GridRow {
            Text("Reference").gridColumnAlignment(.leading)
            Text("Expected")
            Text("Received")
            Text("Variance")
            Text("Reviewed")
          }.font(.caption.bold()).foregroundStyle(.secondary)
          ForEach(rows.indices, id: \.self) { i in
            if !exceptions || !flags[i].isEmpty {
              GridRow {
                VStack(alignment: .leading) {
                  Text(rows[i][0])
                  if !flags[i].isEmpty { Text(flags[i]).font(.caption).foregroundStyle(.orange) }
                }
                Text(rows[i][1])
                Text(rows[i][2])
                Text(rows[i][3])
                if flags[i].isEmpty {
                  Image(systemName: "checkmark").foregroundStyle(.secondary)
                } else {
                  Toggle(
                    "Review record \(i+1)",
                    isOn: Binding(
                      get: { turn.reviewed?.contains(i) == true },
                      set: { value in
                        var reviewed = turn.reviewed ?? []
                        if value { reviewed.insert(i) } else { reviewed.remove(i) }
                        turn.reviewed = reviewed
                      })
                  ).labelsHidden()
                }
              }
            }
          }
        }.monospacedDigit().padding(6)
      }.frame(
        height: min(
          300, CGFloat((exceptions ? flags.filter { !$0.isEmpty }.count : rows.count) * 42 + 46)))
    }.padding().background(.quaternary.opacity(0.4), in: .rect(cornerRadius: 16))
  }
}
struct Conversation: Identifiable, Codable {
  var id = UUID()
  var turns: [Turn] = []
  var mode = "On device"
  var session: String?
  var starred = false
  var title: String { turns.first?.prompt.components(separatedBy: .newlines).first ?? "New chat" }
}
struct ResultText: Decodable, Sendable {
  let text: String
  let sessionId: String?
  var rows: [[String]]?
  var flags: [String]?
}
enum Assistant {
  static func run(_ prompt: String, chat: Conversation, file: String) async throws -> ResultText {
    if chat.mode == "On device" {
      let recent = chat.turns.suffix(3).map { "User: \($0.prompt)\nAssistant: \($0.reply)" }.joined(
        separator: "\n")
      let session = LanguageModelSession(
        instructions:
          "You are Mallee, a helpful assistant. Use concise Australian English and plain text.")
      let answer = try await session.respond(to: "\(recent.suffix(2000))\nUser: \(prompt)\n\(file)")
      return ResultText(text: answer.content, sessionId: nil)
    }
    let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
      .deletingLastPathComponent().deletingLastPathComponent()
    return try await Task.detached {
      let proc = Process()
      let input = Pipe()
      let output = Pipe()
      let node = try? String(
        contentsOf: Bundle.main.bundleURL.appending(path: "Contents/Resources/node-path"),
        encoding: .utf8
      ).trimmingCharacters(in: .whitespacesAndNewlines)
      proc.executableURL = URL(fileURLWithPath: node ?? "/usr/bin/env")
      proc.arguments = (node == nil ? ["node"] : []) + [root.appending(path: "bridge.mjs").path]
      proc.currentDirectoryURL = root
      proc.standardOutput = output
      proc.standardInput = input
      var data = ["prompt": prompt, "mode": chat.mode, "file": file]
      data["session"] = chat.session
      let encoded = try JSONEncoder().encode(data)
      try proc.run()
      try input.fileHandleForWriting.write(contentsOf: encoded)
      try input.fileHandleForWriting.close()
      let response = output.fileHandleForReading.readDataToEndOfFile()
      proc.waitUntilExit()
      guard proc.terminationStatus == 0 else { throw CocoaError(.executableRuntimeMismatch) }
      return try JSONDecoder().decode(ResultText.self, from: response)
    }.value
  }
}

struct Workspace: View {
  @State private var chats: [Conversation] = []
  @State private var active = Conversation()
  @State private var draft = ""
  @State private var query = ""
  @State private var pending = ""
  @State private var error = ""
  @State private var confirm = false
  @State private var file = ""
  @State private var filename = ""
  @State private var choosing = false
  private let sample =
    "reference,expected,received\nINV-901,448.50,448.50\nINV-902,1900,1850\nINV-903,350,350\nINV-904,1260.25,1260.25\nINV-905,890,0"
  private var busy: Bool { !pending.isEmpty }
  private func save() {
    chats.removeAll { $0.id == active.id }
    chats.insert(active, at: 0)
    do {
      UserDefaults.standard.set(try JSONEncoder().encode(chats), forKey: "Mallee.local.v1")
    } catch { self.error = "Couldn’t save chat." }
  }
  private func select(_ item: Conversation) {
    active = item
    file = ""
    filename = ""
    draft = ""
    error = ""
  }
  private func submit() {
    if busy || draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return }
    if active.mode == "DeepSeek Harness" { confirm = true } else { run() }
  }
  private func run() {
    let prompt = draft
    pending = prompt
    draft = ""
    error = ""
    Task {
      defer { pending = "" }
      do {
        let answer = try await Assistant.run(prompt, chat: active, file: file)
        active.turns.append(
          Turn(
            prompt: prompt, reply: answer.text.replacingOccurrences(of: "\u{2014}", with: ","),
            rows: answer.rows, flags: answer.flags))
        active.session = answer.sessionId
        save()
        file = ""
        filename = ""
      } catch {
        draft = prompt
        self.error =
          active.mode == "On device"
          ? "Check Apple Intelligence availability or try a shorter prompt."
          : "Check the input, Node installation and provider settings."
      }
    }
  }
  private var sidebar: some View {
    List {
      Button("New chat", systemImage: "square.and.pencil") { select(Conversation()) }
        .keyboardShortcut("n")
      ForEach([true, false], id: \.self) { star in
        Section(star ? "Starred" : "Recent") {
          ForEach(
            chats.filter {
              $0.starred == star
                && (query.isEmpty || $0.title.localizedCaseInsensitiveContains(query))
            }
          ) { item in
            Button {
              select(item)
            } label: {
              Label(item.title, systemImage: star ? "star.fill" : "bubble.left").lineLimit(1)
            }.buttonStyle(.plain)
          }
        }
      }
    }.disabled(busy).searchable(text: $query, prompt: "Search chats").navigationTitle("Mallee")
      .navigationSplitViewColumnWidth(min: 220, ideal: 245)
  }
  private var composer: some View {
    VStack(alignment: .leading, spacing: 12) {
      if !error.isEmpty { Text(error).foregroundStyle(.red) }
      if !filename.isEmpty {
        Button(filename, systemImage: "xmark.circle") {
          filename = ""
          file = ""
        }
      }
      TextField("How can I help you today?", text: $draft, axis: .vertical).lineLimit(2...7)
        .textFieldStyle(.plain).font(.title3).onSubmit { submit() }
      HStack {
        Button("Attach", systemImage: "paperclip") { choosing = true }.labelStyle(.iconOnly)
          .buttonStyle(.glass)
        Spacer()
        Picker("Engine", selection: $active.mode) {
          ForEach(["On device", "Local tools", "DeepSeek Harness"], id: \.self) { Text($0) }
        }.labelsHidden().fixedSize().disabled(!active.turns.isEmpty)
        Button("Send", systemImage: "arrow.up") { submit() }.labelStyle(.iconOnly).buttonStyle(
          .glassProminent
        ).tint(.orange).keyboardShortcut(.return, modifiers: .command)
      }
    }.disabled(busy).padding(20).glassEffect(in: .rect(cornerRadius: 24))
  }
  var body: some View {
    NavigationSplitView {
      sidebar
    } detail: {
      VStack(spacing: 24) {
        if active.turns.isEmpty && !busy {
          Spacer()
          HStack {
            Image(systemName: "leaf.fill").foregroundStyle(.orange.gradient)
            Text("What’s on your mind?").fontDesign(.serif)
          }.font(.system(size: 38))
        } else {
          ScrollViewReader { proxy in
            ScrollView {
              VStack(alignment: .leading, spacing: 24) {
                ForEach($active.turns) { $item in
                  HStack {
                    Spacer()
                    Text(item.prompt).padding(14).background(
                      .quaternary, in: .rect(cornerRadius: 16))
                  }
                  Label(active.mode, systemImage: "leaf.fill").font(.headline).foregroundStyle(
                    .orange)
                  Text(item.reply).font(active.mode == "Local tools" ? .body.monospaced() : .title3)
                    .textSelection(.enabled)
                  if let rows = item.rows, let flags = item.flags {
                    PaymentReview(turn: $item, rows: rows, flags: flags).onChange(of: item.reviewed)
                    { _, _ in save() }
                  }
                  ShareLink(item: item.report)
                }
                if busy { ProgressView("Working on your request") }
                Color.clear.frame(height: 1).id("end")
              }.padding()
            }.onChange(of: pending) { _, _ in proxy.scrollTo("end") }
          }
        }
        composer
        if active.turns.isEmpty && !busy {
          HStack {
            Button("Reconcile payments", systemImage: "tablecells") {
              active.mode = "Local tools"
              file = sample
              filename = "settlements.csv"
              draft = "Reconcile this file."
            }
            Button("Plan a release", systemImage: "checklist") {
              active.mode = "Local tools"
              draft = "Plan a release"
              file = "Check VoiceOver\nTest payments\nPublish notes"
              filename = "release.txt"
            }
            Button("Draft a brief", systemImage: "doc.text") {
              active.mode = "On device"
              draft = "Draft a three-step briefing for a mobile development team in Melbourne."
            }
          }.buttonStyle(.glass)
          Spacer()
        }
      }.frame(maxWidth: 720).padding(32).navigationTitle(active.title)
        .toolbar {
          if !active.turns.isEmpty {
            Button("Star", systemImage: active.starred ? "star.fill" : "star") {
              active.starred.toggle()
              save()
            }
          }
        }
    }.frame(minWidth: 920, minHeight: 580)
      .fileImporter(isPresented: $choosing, allowedContentTypes: [.plainText, .commaSeparatedText])
    { result in
      do {
        let url = try result.get()
        let granted = url.startAccessingSecurityScopedResource()
        defer { if granted { url.stopAccessingSecurityScopedResource() } }
        guard (try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? Int.max) <= 44000 else {
          throw CocoaError(.fileReadTooLarge)
        }
        file = try String(contentsOf: url, encoding: .utf8)
        filename = url.lastPathComponent
      } catch { self.error = "Choose a UTF-8 text file up to 44 KB." }
    }
      .confirmationDialog(
        "Send this message and any attachment to your configured Harness provider? Tools may run and model charges may apply.",
        isPresented: $confirm, titleVisibility: .visible
      ) { Button("Send to Harness") { run() } }
      .onAppear {
        if let data = UserDefaults.standard.data(forKey: "Mallee.local.v1"),
          let saved = try? JSONDecoder().decode([Conversation].self, from: data)
        {
          chats = saved
        }
      }
  }
}
@main struct Mallee: App {
  var body: some Scene {
    Window("Mallee", id: "mallee") { Workspace() }.defaultSize(width: 1190, height: 760)
  }
}
