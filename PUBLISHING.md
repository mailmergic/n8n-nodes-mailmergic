# Publishing (for the MailMergic team)

n8n only verifies community nodes that are published to npm **from a public GitHub repository through GitHub Actions with provenance**, with the same author on npm and GitHub and an MIT license. So before release:

1. On npmjs.com, create the package's trusted publisher: GitHub Actions, that repository, workflow `publish.yml` (see the comments in `.github/workflows/publish.yml`).
2. Run `npm run release` locally. It lints, builds, bumps the version, updates the changelog, tags and pushes; the tag triggers `publish.yml`, which publishes to npm with provenance.
3. Submit the package for verification at https://creators.n8n.io/nodes (reviews can take up to four weeks).

Local checks: `npm install`, `npm run build`, `npm run lint` (n8n's verification rules), `npm test` (runs the built node against a fake n8n context and a fake MailMergic API), `npx n8n-node cloud-support` (Cloud eligibility). `npm run dev` starts n8n with the node for a manual test; it needs Docker or Podman.
