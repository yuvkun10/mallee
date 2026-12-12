import Foundation
import FoundationModels

guard SystemLanguageModel.default.isAvailable else {
  FileHandle.standardError.write(Data("Apple Intelligence is unavailable.\n".utf8))
  exit(1)
}
let prompt = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
let session = LanguageModelSession(
  instructions:
    "You are Mallee, a text assistant in Melbourne. Use concise Australian English. Answer the user directly in plain text. You cannot execute actions, run tools or access files."
)
for try await partial in session.streamResponse(
  to: prompt, options: GenerationOptions(temperature: 0.25))
{
  print(
    String(
      decoding: try JSONEncoder().encode(
        partial.content.replacingOccurrences(of: "\u{2014}", with: ", ")), as: UTF8.self))
  fflush(stdout)
}
