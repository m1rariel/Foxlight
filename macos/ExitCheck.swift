// Closing the last window also triggers applicationShouldTerminate. Only
// approve one save, and ignore reentrant requests during the modal warning.
final class ExitCheck {
    enum Choice { case retry, cancel, discard }
    private var checking = false
    private(set) var approved = false
    var handlesFocusLoss: Bool { checking || approved }

    func request(save: () -> Bool, warning: () -> Choice) -> Bool {
        if approved { return true }
        guard !checking else { return false }
        checking = true
        defer { checking = false }
        while !save() {
            switch warning() {
            case .retry: continue
            case .cancel: return false
            case .discard: approved = true; return true
            }
        }
        approved = true
        return true
    }
}
