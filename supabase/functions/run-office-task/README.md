# Run AI Task · Deployment checklist

The Task Center's **Jalankan AI** action invokes the Supabase Edge Function
`run-office-task`. The function verifies the signed-in Supabase user, loads only
that user's `office_tasks` row, sends its title and notes to OpenAI, and saves
the text result to `execution_result`.

## Deployment

The Supabase GitHub integration for this repository should be configured to deploy
database migrations and Edge Functions from the production branch `main`.

1. Confirm the migration `supabase/migrations/20261129223000_office_task_execution.sql`
   is applied to the connected Supabase project.
2. Confirm the Edge Function `run-office-task` is deployed from
   `supabase/functions/run-office-task/index.ts`.
3. In Supabase Dashboard → Edge Functions → Secrets, add:
   - Name: `OPENAI_API_KEY`
   - Value: your OpenAI API key (keep it private; never commit it to GitHub or put it in browser HTML).
4. Open the Task Center, reload, and press **Jalankan AI** on a task.

## Behavior and limitations

- The function produces a text response only. It does not send email, edit GitHub,
  browse private data, or perform external actions.
- A task's AI execution state and output are saved in `office_tasks`.
- The browser uses the user's Supabase session. The service-role key is never sent
  to the browser; the Edge Function uses it server-side only.
- If `OPENAI_API_KEY` is absent, the function returns a configuration error.
