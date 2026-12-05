import { NextResponse } from "next/server";

// Glama's proof that this domain's MCP server is ours: the claim token from the
// owner's Glama account (glama.ai/mcp/schemas/connector.json). It names no person;
// it stays published for the listing to stay verified.
export function GET() {
  return NextResponse.json(
    { $schema: "https://glama.ai/mcp/schemas/connector.json", claim: "glama_claim_zsgiZ43eeN5VWxHBGtsJ9rxk2XtFFDHl" },
    { headers: { "Cache-Control": "public, s-maxage=86400" } },
  );
}
