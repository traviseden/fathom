/** The diagrams behind the live examples on the home page. */
const software: Record<string, string> = {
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
  %% @note Orders are the center of it. Everything a customer
  %%   has bought hangs off one.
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

/** Nothing here is software: a place, the people in it, a machine and a process. */
const bakery: Record<string, string> = {
  "fathom.mmd": `flowchart LR
  store[Storeroom] --> bench[Mixing bench]
  bench --> proof[Proofing room]
  proof --> oven[Deck oven]
  oven --> shop[Shop counter]

  %% @title A bakery
  %% @dive bench ./dough.fathom.mmd
  %% @dive oven ./oven.fathom.mmd
  %% @dive shop ./counter.fathom.mmd
  %% @info store Flour is used oldest sack first.
  %%   - Rye and wheat are kept apart
  %%   - A delivery arrives every Tuesday
  %% @info proof Held at 26 degrees. Dough stays until it has
  %%   doubled, which takes about ninety minutes.
`,
  "dough.fathom.mmd": `flowchart TD
  weigh[Weigh flour, water, salt] --> mix[Mix]
  starter[(Sourdough starter)] --> mix
  mix --> rest[Rest 30 minutes]
  rest --> fold{Folded<br/>four times?}
  fold -- no --> rest
  fold -- yes --> shape[Shape loaves]

  %% @title Making the dough
  %% @info starter Fed every morning with equal parts flour and
  %%   water. It is older than the bakery.
  %% @info fold Folding builds strength without kneading.
`,
  "oven.fathom.mmd": `stateDiagram-v2
  [*] --> cold
  cold --> heating: lit at 3 am
  heating --> ready: stone at 250 degrees
  ready --> baking: loaves loaded
  baking --> ready: 40 minutes
  ready --> cooling: last batch out
  cooling --> cold

  %% @title The deck oven
  %% @note One oven bakes everything, so its hours set the rhythm
  %%   for the whole bakery.
  %% @info baking Steam for the first ten minutes, then the vent
  %%   opens so the crust can set.
`,
  "counter.fathom.mmd": `sequenceDiagram
  participant customer as Customer
  participant till as Till
  participant baker as Baker

  customer->>till: Two loaves, one sliced
  till->>baker: Slice one
  baker-->>till: Sliced and bagged
  till-->>customer: Bread and change

  %% @title At the counter
  %% @info till Whoever is free serves. Before eight that is
  %%   usually the baker.
`,
}

export const EXAMPLES = [
  { id: "software", name: "A web app", diagrams: software },
  { id: "bakery", name: "A bakery", diagrams: bakery },
] as const
