
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://xvtmmjpqobctsehivias.supabase.co'

const supabasePublishableKey = 'sb_publishable_ukSaiOZw75UYFcuuGQAqwA_Jqov-5Hx'

export const supabase = createClient(
  supabaseUrl,
  supabasePublishableKey
)
