# 10. End-to-end: loading routes from a stream

Part of the [control flow proposal](00-overview.md). One script that uses every topic: a
suspending iterator ([07](07-iteration-and-effects-in-traits.md)), `for` and labeled loops
([04](04-loops-and-jumps.md)), `match` on a union ([01](01-match-and-patterns.md),
[03](03-type-tests-and-unions.md)), `let else` ([02](02-conditional-binding.md)), jumps inside `try`
and `give` ([05](05-return-give-and-calls-in-place.md)), `defer` ([06](06-defer.md)), the
collection traits ([08](08-collections.md)), and `var self` with `&` ([09](09-mutation.md)).

## Host package `net`, file `lines.nv`

A host package is a set of `.nv` modules under a name the host chooses, and the host implements
the bodyless functions (`docs/embedding.md`, `examples/host/files/io.nv`).

```nieve
pub struct IoError {
    message: String,
}

pub struct ParseError {
    line: Int,
    message: String,
}

pub struct Blank {}

pub enum Route {
    Static(String),
    Proxy { host: String, port: Int },
}

pub struct LineReader {}

pub impl Iterator<String> for LineReader {
    effect Next = suspend throws IoError;

    function next(var self) -> Option<String> effects Next;
}

pub function open_lines(_ address: String) -> LineReader;

pub function parse_line(_ line: String, at number: Int) -> Route throws ParseError | Blank;

pub function record(_ message: String) -> Unit;
```

## Script `routes.nv`

```nieve
#![scope::import(net::lines, members: [open_lines, parse_line, record])]
#![scope::import(net::lines, types: [IoError, ParseError, Blank, Route])]
#![scope::import(nv::op, members: [concat])]

pub struct Stats {
    var parsed: Int = 0,
    var skipped: Int = 0,
}

impl Stats {
    function count(var self, _ outcome: Result<Route, ParseError | Blank>) -> Unit {
        match outcome {
            .Ok(_) -> { self.parsed = add(self.parsed, 1); },
            .Err(Blank()) -> { self.skipped = add(self.skipped, 1); },
            .Err(ParseError(line:, ..)) if less_than(line, 1) -> {},
            .Err(ParseError(..)) -> { self.skipped = add(self.skipped, 1); },
        };
    }
}

function load_routes(_ address: String) -> Vec<Route> throws IoError {
    defer { exit ->
        match exit {
            .Ok(()) -> record("routes loaded"),
            .Err(IoError(message:)) -> record(message),
        };
    }
    var routes: Vec<Route> = [];
    var stats = Stats();
    var number = 0;
    for line in open_lines(address) {
        number = add(number, 1);
        let outcome = try { parse_line(line, at: number) };
        stats.count(outcome);
        let .Ok(route) = outcome else {
            continue;
        };
        routes.push(route);
    }
    routes
}

function first_proxy_port(_ routes: List<Route>, avoiding blocked: Set<Int>) -> Option<Int> {
    var found: Option<Int> = .None;
    search: for route in routes {
        let .Proxy(port:, ..) = route else {
            continue search;
        };
        if blocked.contains(port) {
            continue search;
        };
        found = .Some(port);
        break search;
    }
    found
}

function label(_ route: Option<Route>) -> String {
    route.map({ inner ->
        match inner {
            .Static(path) -> path,
            .Proxy(host:, port: 80) -> host,
            .Proxy(host:, ..) -> {
                give concat(host, ":custom");
            },
        }
    }).unwrap_or("none")
}

function bump_port(on var route: Route, by step: Int) -> Unit {
    if let .Proxy(host:, port:) = route {
        route = .Proxy(host: host, port: add(port, step));
    };
}

function exit_code(_ error: IoError | ParseError) -> Int {
    if is<IoError>(error) { 74 } else { 65 }
}

function start(_ address: String) -> Int throws IoError {
    let routes = load_routes(address);
    let blocked = Set [22, 23];
    let .Some(port) = first_proxy_port(routes, avoiding: blocked) else {
        return 0;
    };
    var first = Route::Proxy(host: "edge", port: port);
    bump_port(on: &first, by: 1);
    let Route::Proxy(port: bumped, ..) = first else {
        return port;
    };
    bumped
}
```

## What each part shows

- **Stream.** `open_lines` returns a `LineReader`, whose `Next` is `suspend throws IoError`. The
  `for` in `load_routes` may suspend and throws `IoError`, so `load_routes` declares
  `throws IoError`. It has no `effects` clause, so suspension stays inferred.
- **`try` with a jump.** `try { parse_line(...) }` captures `ParseError | Blank`, so those do not
  escape. The `let .Ok(route) = outcome else { continue; }` skips bad lines.
- **Union `match`.** `Stats.count` matches `.Err(Blank())` and `.Err(ParseError(..))` directly on
  the `ParseError | Blank` union. The guarded arm does not count toward exhaustiveness, so the
  unguarded `ParseError(..)` arm is required.
- **`var self`.** `stats.count(outcome)` assigns `var` fields; `stats` is a `var` local.
- **`defer` with `exit`.** Only `IoError` can be thrown after the `defer`, so `exit` is
  `Result<Unit, IoError>`, and the two arms are exhaustive. `IoError(message:)` is a struct
  pattern on a struct, not a union, which is allowed.
- **Collections.** `routes` is a `Vec<Route>` passed as `List<Route>`. `Set [22, 23]` builds an
  `IndexSet<Int>`, passed as `Set<Int>`. `contains` uses `equals` on `Int`.
- **Labeled loop.** `search:` labels the only loop, so `continue search;` and `break search;` could
  also be written without the label. The label shows the spelling.
- **`give`.** The third arm ends the lambda with `give`. The `.unwrap_or("none")` call is outside
  it.
- **Writable place.** `bump_port(on: &first, by: 1)` assigns `route` inside the callee, so
  `first` changes. Construction writes `host: host`; the `host:` shorthand is only for patterns.
- **Type test.** `exit_code` narrows with `is<IoError>`. The `else` branch is `ParseError`.
- **`return` from `let else`.** `start` returns early in two places.

Check it with `nieve check routes.nv --host path/to/net` (`docs/embedding.md`).
