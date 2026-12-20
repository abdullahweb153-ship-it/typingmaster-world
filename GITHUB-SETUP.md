# GitHub starting-point checklist

This package is prepared from the supplied Typing Master source. It keeps the app code and test sources, removes generated test-output files and the local `admin.js.diff`, and moves Supabase browser configuration to build-time environment variables.

## Before the first commit

1. Keep the original RAR as your untouched backup. Work from this extracted folder.
2. In Netlify, add `SUPABASE_URL` and `SUPABASE_ANON_KEY` under your site's environment variables. Use the Supabase Project URL and the **publishable/anon** client key only. Never use `service_role` or `sb_secret_`.
3. Do not create or upload a `.env` file with real values. `.env` and generated `config.runtime.js` are ignored by Git. `.env.example` contains only empty variable names.
4. Confirm that the Netlify deploy still works after connecting the GitHub repository. The build command in `netlify.toml` generates `config.runtime.js` from the Netlify environment variables.
5. Before committing, run `git status --short` and confirm `.env` and `config.runtime.js` are not listed. You can also run `git check-ignore -v .env config.runtime.js`.

## Create the starting commit

Run these commands from this project folder in a terminal:

```bash
git init
git branch -M main
git add -A
git status --short
git commit -m "Starting point: Typing Master before kickoff"
```

Then create an empty GitHub repository and connect/push it (replace the URL with your own repository URL):

```bash
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

Do this before the organizer's kickoff deadline. Do not amend or backdate the commit. Save the commit URL after pushing.

## After pushing

- Take a screenshot of Netlify's Deploys list showing a deploy dated before 14 December, and save that deploy's URL if available.
- Put the starting commit URL, screenshot and old deploy URL in your hackathon submission.
- After kickoff, make new commits as you work so judges can distinguish the new changes.

## Supabase safety

The browser necessarily receives the publishable/anon key at runtime. That key is public by design; database safety depends on correct Row Level Security and policies. A Supabase `service_role` / `sb_secret_` key is private and must never be used in this frontend project. If a private key was ever committed or exposed, rotate it in Supabase.
