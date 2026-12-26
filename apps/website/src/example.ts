/** The diagrams behind the live example on the home page. */
export const example: Record<string, string> = {
  "fathom.mmd": `flowchart LR
  visitor([Visitor]) --> web[Website]
  web --> api[API]
  api --> db[(Database)]
  api --> queue[[Job queue]]

  %% @title Infrastructure
  %% @dive web ./web
  %% @dive db ./db
  %% @info api Stateless HTTP service behind the load balancer.
  %%   - Sessions live in a signed cookie
  %%   - Every write goes through \`db\`
  %% @info queue Retries each job three times, then parks it
  %%   for a human to look at.
`,
  "db/fathom.mmd": `erDiagram
  USER ||--o{ ORDER : places
  ORDER ||--|{ LINE_ITEM : contains
  PRODUCT ||--o{ LINE_ITEM : "is sold as"
  USER {
    uuid id PK
    string email
  }
  ORDER {
    uuid id PK
    uuid user_id FK
    string status
  }
  LINE_ITEM {
    uuid order_id FK
    uuid product_id FK
    int quantity
  }
  PRODUCT {
    uuid id PK
    string name
    int price_cents
  }

  %% @title Database schema
  %% @info ORDER \`status\` is one of **cart**, **paid**, **shipped**
  %%   or **refunded**. Rows are never deleted.
`,
  "web/fathom.mmd": `flowchart TD
  home[Home] --> product[Product page]
  product --> cart[Cart]
  cart --> checkout[Checkout]
  checkout --> done[Order confirmed]
  home --> account[Account]

  %% @title Page map
  %% @dive checkout ./checkout.fathom.mmd
  %% @info account Signed-in visitors only. Everyone else is
  %%   sent to the home page.
`,
  "web/checkout.fathom.mmd": `stateDiagram-v2
  [*] --> editing
  editing --> validating: submit
  validating --> editing: invalid
  validating --> paying: valid
  paying --> failed: card declined
  failed --> editing: try again
  paying --> confirmed: charge succeeded
  confirmed --> [*]

  %% @title Checkout page
  %% @info paying The form is locked while the charge is in flight,
  %%   so a double click cannot pay twice.
`,
}
