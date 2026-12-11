<?php
// JSON endpoint for the enquiry popup and the contact page form. Sends via the Brevo transactional API.
declare(strict_types=1);

require __DIR__ . '/includes/mail/enquiry-email.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') respond(405, ['ok' => false, 'error' => 'Method not allowed.']);
// A JSON content type cannot be sent cross-site without a CORS preflight, which this endpoint never allows
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) respond(415, ['ok' => false, 'error' => 'Unsupported request.']);

$input = json_decode(file_get_contents('php://input', false, null, 0, 65536) ?: '', true);
if (!is_array($input)) respond(400, ['ok' => false, 'error' => 'Invalid request.']);

$forms = enquiryForms();
$type = (string) ($input['form'] ?? '');
if (!isset($forms[$type])) respond(400, ['ok' => false, 'error' => 'Invalid request.']);

// Honeypot: bots fill it, people never see it. Pretend success so bots learn nothing.
if (!empty($input['website'])) respond(200, ['ok' => true]);

// Whitelist fields from the form definition; trim, cap length, flatten to string lists
$allowed = [];
foreach ($forms[$type]['groups'] as [, , $names]) $allowed = array_merge($allowed, $names);
$data = [];
foreach ($allowed as $field) {
    $value = $input['fields'][$field] ?? [];
    $value = array_map(static fn($v) => mb_substr(trim((string) (is_scalar($v) ? $v : '')), 0, 1000), array_slice(is_array($value) ? $value : [$value], 0, 20));
    $value = array_values(array_filter($value, static fn($v) => $v !== ''));
    if ($value) $data[$field] = $value;
}

foreach ($forms[$type]['required'] as $field) {
    if (empty($data[$field])) respond(422, ['ok' => false, 'error' => 'Please complete all required fields.']);
}
$email = $data['Email'][0];
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) respond(422, ['ok' => false, 'error' => 'Enter a valid email address.']);

$config = is_file(__DIR__ . '/config.local.php') ? require __DIR__ . '/config.local.php' : [];
if (empty($config['to'])) respond(503, ['ok' => false, 'error' => 'Email is not configured.']);

$mail = renderEnquiryEmail($type, $data);

// SMTP relay takes priority over the API key when its password is set
if (!empty($config['smtp_pass'])) {
    require __DIR__ . '/includes/mail/smtp.php';
    if (!smtpSend($config, $config['to'], $config['to_name'] ?? $config['to'], $email, $data['Full name'][0], $mail['subject'], $mail['html'], $mail['text'])) {
        respond(502, ['ok' => false, 'error' => 'We could not send your enquiry. Please try again or email us directly.']);
    }
    respond(200, ['ok' => true]);
}

if (empty($config['brevo_key'])) {
    if (empty($config['debug'])) respond(503, ['ok' => false, 'error' => 'Email is not configured.']);
    // Dev only: keep the rendered email for visual review instead of sending
    @file_put_contents(__DIR__ . '/storage/last-enquiry.html', $mail['html']);
    respond(200, ['ok' => true]);
}

$payload = [
    'sender' => ['name' => $config['from_name'] ?? 'Shalento Website', 'email' => $config['from_email']],
    'to' => [['email' => $config['to'], 'name' => $config['to_name'] ?? $config['to']]],
    'cc' => array_map(static fn($e) => ['email' => $e], array_values(array_filter((array) ($config['cc'] ?? [])))) ?: null,
    'replyTo' => ['email' => $email, 'name' => $data['Full name'][0]],
    'subject' => $mail['subject'],
    'htmlContent' => $mail['html'],
    'textContent' => $mail['text'],
];
$payload = array_filter($payload, static fn($v) => $v !== null);

$ch = curl_init('https://api.brevo.com/v3/smtp/email');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => json_encode($payload),
    CURLOPT_HTTPHEADER => ['accept: application/json', 'content-type: application/json', 'api-key: ' . $config['brevo_key']],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
]);
$response = curl_exec($ch);
$status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($status < 200 || $status >= 300) {
    error_log('Brevo send failed (' . $status . '): ' . substr((string) $response, 0, 300));
    respond(502, ['ok' => false, 'error' => 'We could not send your enquiry. Please try again or email us directly.']);
}
respond(200, ['ok' => true]);
