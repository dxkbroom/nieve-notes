# 09. End-to-end: invoices

Part of the [strings proposal](00-overview.md). One script that uses every topic: the literal forms
([01](01-literals-and-escapes.md)), interpolation and labels ([02](02-interpolation.md)), typed
interpolated literals ([03](03-typed-interpolated-literals.md)), the text types
([04](04-text-types.md)), `Display` and `Debug` ([05](05-text-and-display.md),
[06](06-display-and-debug.md)), and compile-time evaluation ([07](07-comptime-and-evaluation.md)).

The script uses the control flow of the earlier batch (`for`, `match`, `break`, `var` and `&`) as it
is on `main`, and the proposed text API of [04](04-text-types.md). Its forms are **Proposed**; the
shape of its trait and operation declarations is checked in `snippets/`.

## Package `billing`, file `money.nv`

```nieve
#![scope::import(nv::op, members: [interpolate])]
#![scope::import(nv::text, types: [StringBuilder])]

pub enum Currency {
    Usd,
    Eur,
}

impl Currency {
    pub function code(self) -> String {
        match self {
            .Usd -> "USD",
            .Eur -> "EUR",
        }
    }
}

pub struct Money {
    major: Int,
    minor: Int,
    currency: Currency,
}

pub impl Display for Money {
    function display(self, into var out: StringBuilder) -> Unit {
        out.append(self.currency.code());
        out.append(" ");
        interpolate(&out, self.major);
        out.append(".");
        interpolate(&out, self.minor, width: 2, fill: '0');
    }
}

// A labeled overload: \(price, symbol: true) writes "$19.99" or "EUR 19.99".
pub impl interpolate for StringBuilder {
    function interpolate(var self, _ value: Money, symbol: Bool) -> Unit {
        match value.currency {
            .Usd if symbol -> self.append("$"),
            _ -> {
                self.append(value.currency.code());
                self.append(" ");
            },
        };
        interpolate(&self, value.major);
        self.append(".");
        interpolate(&self, value.minor, width: 2, fill: '0');
    }
}
```

- `Money` is `Display` because it implements the trait; the bundled generic overload picks it up.
- `symbol:` is a label on a second overload, supplied automatically by this package because `Money`
  is one of its parameter types ([02](02-interpolation.md#meaning), rule 11).

## Package `billing`, file `invoice.nv`

```nieve
#![scope::import(billing::money, types: [Money, Currency])]
#![scope::import(nv::op, members: [equals, multiply])]
#![scope::import(nv::text, types: [Markdown, StringBuilder])]
#![scope::import(sql, types: [Sql])]
#![scope::import(html, types: [Html])]

const VERSION = "2.1";

const BANNER = """
    Invoice report v\(VERSION)
    ==========================
    """;

const SKU_PATTERN = r"^[A-Z]{3}-\d{4}$";
const PDF_MAGIC = b"%PDF-";

pub struct Line {
    sku: String,
    quantity: Int,
    price: Money,
}

pub struct Invoice {
    id: Int,
    customer: String,
    lines: Vec<Line>,
    #[debug::redact]
    token: String,
}

pub impl Debug for Line {}
pub impl Debug for Invoice {}

function render_line(_ line: Line, at number: Int) -> String {
    "\(number, width: 2) | \(line.sku, width: 8) | \(line.quantity, width: 3) x \(line.price)"
}

function render(_ invoice: Invoice) -> String {
    var out = StringBuilder::new(capacity: 512);
    out.append(BANNER);
    out.append("\n");
    var number = 1;
    for line in invoice.lines {
        out.append(render_line(line, at: number));
        out.append("\n");
        number = add(number, 1);
    }
    out.build()
}

function lookup(_ invoice: Invoice) -> Sql {
    Sql "SELECT * FROM invoices WHERE id = \(invoice.id) AND customer = \(invoice.customer)"
}

function page(_ invoice: Invoice) -> Html {
    Html """
        <h1>Invoice \(invoice.id)</h1>
        <p>\(invoice.customer)</p>
        """
}

function headline(_ invoice: Invoice, _ total: Money) -> Markdown {
    Markdown "**\(invoice.customer)** owes \(total)"
}

function price_tag(_ price: Money) -> String {
    "\(price, symbol: true)"
}

function initials(_ name: String) -> String {
    var out = StringBuilder::new();
    for word in name.split(by: " ") {
        for cluster in word.graphemes() {
            out.append(cluster.string());
            break;
        }
    }
    out.build()
}

function checksum(_ data: Bytes) -> String {
    var out = StringBuilder::new(capacity: multiply(2, data.size()));
    for byte in data {
        out.append("\(byte, radix: .Hex, width: 2, fill: '0')");
    }
    out.build()
}

function is_pdf(_ data: Bytes) -> Bool {
    match data.slice(from: 0, to: 5) {
        .Some(head) -> equals(head, PDF_MAGIC),
        .None -> false,
    }
}

function trace(_ invoice: Invoice) -> String {
    "\(debug(invoice, pretty: true))"
}
```

## What each part exercises

| Construct | Topic |
| :--- | :--- |
| `BANNER`: multiline, margin, hole filled from a constant, evaluated by the checker | 01, 02, 07 |
| `SKU_PATTERN` and `PDF_MAGIC`: raw string, byte string | 01 |
| `\(number, width: 2)` and `\(byte, radix: .Hex, width: 2, fill: '0')`: bundled labels | 02, 06 |
| `\(price, symbol: true)`: a label supplied by the type's own package | 02 |
| `Sql "..."`: `String` and `Int` become bound parameters | 03 |
| `Html """..."""`: the customer name is escaped, the markup is not | 03 |
| `Markdown "**\(...)**"`: `String` escaped, `Money` through `Display` | 03, 06 |
| `graphemes()`, `split(by:)`, `Bytes`, `slice` returning `Option` | 04 |
| `impl Display for Money` writes into the builder; `impl Debug` derives; `#[debug::redact]` | 05, 06 |

## Expected values

For an invoice with id `7`, customer `"Ana <Perez>"`, and one line `Line(sku: "ABC-0001",
quantity: 2, price: Money(major: 19, minor: 5, currency: .Eur))`:

| Call | Result |
| :--- | :--- |
| `render_line(line, at: 1)` | `" 1 | ABC-0001 |   2 x EUR 19.05"` |
| `lookup(invoice)` | text `SELECT * FROM invoices WHERE id = ? AND customer = ?`, binds `[7, "Ana <Perez>"]` |
| `page(invoice)` | `"<h1>Invoice 7</h1>\n<p>Ana &lt;Perez&gt;</p>"` |
| `headline(invoice, Money(major: 19, minor: 5, currency: .Usd))` | `Markdown "**Ana \<Perez\>** owes USD 19.05"` |
| `price_tag(Money(major: 19, minor: 5, currency: .Usd))` | `"$19.05"` |
| `initials("Ana Maria Perez")` | `"AMP"` |
| `checksum(b"\x07\xff")` | `"07ff"` |
| `is_pdf(b"%PDF-1.7")` | `true` |

## Errors the same script would produce if edited

```nieve
function broken(_ invoice: Invoice) -> String {
    let a = "id \(invoice)";             // nv::semantic::not_interpolatable: Invoice has no Display
    let b: Sql = "id = \(invoice.id)";   // nv::semantic::binding_type: write Sql "..."
    let c = "price \(invoice.lines.get(at: 0), symbol: true)";   // argument_type: Option, not Money
    let d = #:md("owes \(invoice.id)");  // nv::semantic::literal_argument
    let e = 'ab';                        // nv::syntax::char_literal_length
    let f = b"caf\u{e9}";                // nv::syntax::byte_literal_escape
    for c in invoice.customer { }        // nv::semantic::not_iterable: use .chars() or .graphemes()
    a
}
```

## Acceptance

Every snippet in this folder is in one of three states, so none is ambiguous:

1. **Checks today.** The trait, operation and `var self` overload declarations in
   `snippets/builder_target.nv` and `snippets/display_debug.nv` pass `nieve check` at `017ce1d`.
2. **Checks after the batch.** All other snippets in this folder, once their PR in
   [00](00-overview.md#pr-stack) lands. The script above checks against its host packages `sql` and
   `html`, which are written like the `Sql` and `Html` targets in
   [03](03-typed-interpolated-literals.md).
3. **Shows a diagnostic.** A block whose comments name a code reports exactly that code.
