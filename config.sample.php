<?php
// Copy to config.local.php (gitignored) and fill in. Never commit real keys.
return [
    'to'          => 'vishal@intersmart.in',
    'to_name'     => 'Shalento Medical Journey',
    'from_email'  => 'noreply@shalentomedicaljourney.co.uk', // must be a verified sender/domain in Brevo
    'from_name'   => 'Shalento Website',
    'brevo_key'   => '',    // Brevo > SMTP & API > API keys (v3)
    'debug'       => false, // true + empty key: writes the rendered email to storage/last-enquiry.html instead of sending
];
