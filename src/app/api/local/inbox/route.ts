import { api, json } from '@/lib/server/http';
import { assertLocalRequest } from '@/lib/local/config';
import { localPool } from '@/lib/local/database';
export const GET = api(async (request) => {
  assertLocalRequest(request);
  const { rows } = await localPool().query(
    'select id,recipient,subject,body,created_at from local_dev.inbox order by created_at desc limit 100'
  );
  return json({ messages: rows });
});
