export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const response = await fetch(
      "https://api.github.com/repos/DS123-ally/PDFForge",
      {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );

    if (!response.ok) throw new Error("GitHub returned an error");

    const repository: unknown = await response.json();
    if (
      typeof repository !== "object" ||
      repository === null ||
      !("stargazers_count" in repository) ||
      typeof repository.stargazers_count !== "number" ||
      !Number.isInteger(repository.stargazers_count)
    ) {
      throw new Error("GitHub returned an invalid star count");
    }

    return Response.json(
      { count: repository.stargazers_count },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch {
    return Response.json(
      { count: null },
      {
        status: 503,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  }
}
