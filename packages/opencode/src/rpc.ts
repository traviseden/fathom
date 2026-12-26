import { Rpc } from "@opencode/plugin/rpc"

/** The contract between the plugin's server part and its desktop part. */
export const Fathom = Rpc.define({
  id: "fathom",
  methods: {
    /** Starts the local viewer for this project, if it is not running, and returns its URL. */
    viewer: {
      // Never empty on the wire: the desktop host cannot send an empty object, which arrives as an array.
      input: {
        type: "object",
        properties: { client: { type: "string" } },
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { url: { type: "string" }, diagrams: { type: "number" } },
        required: ["url", "diagrams"],
        additionalProperties: false,
      },
    },
    /** Validates every diagram in this project. */
    check: {
      input: {
        type: "object",
        properties: { changed: { type: "boolean" } },
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { ok: { type: "boolean" }, report: { type: "string" } },
        required: ["ok", "report"],
        additionalProperties: false,
      },
    },
  },
  events: {},
})
