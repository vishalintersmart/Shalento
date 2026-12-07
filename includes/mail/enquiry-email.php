<?php
// Builds the notification email. Layout mirrors the enquiry popup: navy title, gold quote, uppercase group legends, pill chips, gold-edged note.
const MAIL_NAVY = '#223050';
const MAIL_GOLD_TEXT = '#7f6633';
const MAIL_GOLD_LIGHT = '#d8bf88';
const MAIL_SURFACE = '#f0f0f0';
const MAIL_DIVIDER = '#d4d4d4';
const MAIL_MUTED = '#475569';
const MAIL_HEADING = '#0f172a';
const MAIL_FONT = "Inter,'Segoe UI',Arial,sans-serif";

function mailEsc($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

// Form definitions: each group = legend + kind (fields | chips | text) + the posted field names, in popup order.
function enquiryForms(): array
{
    return [
        'enquiry' => [
            'title' => 'New consultation enquiry',
            'quote' => 'Start your healthcare journey',
            'intro' => 'Submitted through the enquiry popup. Reply directly to this email to reach the sender.',
            'subject' => 'Consultation request',
            'required' => ['Full name', 'Email', 'Phone', 'Country', 'Privacy notice acknowledged'],
            'groups' => [
                ['Your contact details', 'fields', ['Full name', 'Email', 'Phone', 'Country']],
                ['Healthcare service', 'chips', ['Healthcare service']],
                ['Preferred destination', 'chips', ['Preferred destination']],
                ['How can we help?', 'chips', ['How can we help']],
                ['Travel plans', 'chips', ['Travel plans']],
                ['Additional information', 'text', ['Message']],
                ['Consent', 'chips', ['Privacy notice acknowledged', 'Authorised to submit for another patient']],
            ],
        ],
        'contact' => [
            'title' => 'New website enquiry',
            'quote' => 'Tell us how we can help',
            'intro' => 'Submitted through the contact page. Reply directly to this email to reach the sender.',
            'subject' => 'Website enquiry',
            'required' => ['Full name', 'Email', 'Phone', 'Message', 'Consent'],
            'groups' => [
                ['Your details', 'fields', ['Full name', 'Email', 'Phone', 'Country']],
                ['Preferred contact method', 'chips', ['Preferred contact method']],
                ['Nature of enquiry', 'chips', ['Nature of enquiry']],
                ['Your message', 'text', ['Message']],
                ['Consent', 'chips', ['Consent']],
            ],
        ],
    ];
}

function mailLegend(string $text): string
{
    return '<p style="margin:0 0 14px;font-size:15px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:' . MAIL_NAVY . ';">' . mailEsc($text) . '</p>';
}

function mailGroup(string $legend, string $kind, array $names, array $data): string
{
    $out = '';
    if ($kind === 'fields') {
        foreach ($names as $name) {
            if (empty($data[$name])) continue;
            $out .= '<p style="margin:0 0 4px;font-size:14px;color:' . MAIL_MUTED . ';">' . mailEsc($name) . '</p>'
                . '<p style="margin:0 0 14px;padding:13px 16px;border:1px solid ' . MAIL_DIVIDER . ';border-radius:16px;background:' . MAIL_SURFACE . ';font-size:16px;color:' . MAIL_HEADING . ';">' . mailEsc(implode(', ', $data[$name])) . '</p>';
        }
    } elseif ($kind === 'chips') {
        foreach ($names as $name) {
            foreach ($data[$name] ?? [] as $value) {
                // Selected chip = navy pill with a gold inner edge, as in the popup; consent boxes carry "Yes", so show the field name instead
                $label = $value === 'Yes' ? $name : $value;
                $out .= '<span style="display:inline-block;margin:0 8px 8px 0;padding:10px 18px;border:1px solid ' . MAIL_NAVY . ';border-radius:200px;background:' . MAIL_NAVY . ';box-shadow:inset 0 0 0 1px ' . MAIL_GOLD_LIGHT . ';font-size:15px;color:#ffffff;">' . mailEsc($label) . '</span>';
            }
        }
    } else {
        foreach ($names as $name) {
            if (empty($data[$name])) continue;
            $out .= '<p style="margin:0;padding:13px 16px;border:1px solid ' . MAIL_DIVIDER . ';border-radius:16px;background:' . MAIL_SURFACE . ';font-size:16px;line-height:1.6;color:' . MAIL_HEADING . ';white-space:pre-wrap;">' . mailEsc(implode(', ', $data[$name])) . '</p>';
        }
    }
    if ($out === '') return '';
    return '<tr><td style="padding:0 0 28px;">' . mailLegend($legend) . $out . '</td></tr>';
}

function renderEnquiryEmail(string $type, array $data): array
{
    $form = enquiryForms()[$type];
    $name = $data['Full name'][0] ?? '';

    $body = '';
    $text = $form['title'] . "\n\n";
    foreach ($form['groups'] as [$legend, $kind, $names]) {
        $body .= mailGroup($legend, $kind, $names, $data);
        $lines = [];
        foreach ($names as $field) {
            if (!empty($data[$field])) $lines[] = $field . ': ' . implode(', ', $data[$field]);
        }
        if ($lines) $text .= strtoupper($legend) . "\n" . implode("\n", $lines) . "\n\n";
    }

    $html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . mailEsc($form['title']) . '</title></head>'
        . '<body style="margin:0;padding:24px 12px;background:#f8f5ee;font-family:' . MAIL_FONT . ';color:#484848;">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:30px;overflow:hidden;">'
        . '<tr><td style="padding:40px 32px 20px;text-align:center;">'
        . '<h1 style="margin:0;font-size:24px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;line-height:1.2;color:' . MAIL_NAVY . ';">' . mailEsc($form['title']) . '</h1>'
        . '<p style="margin:12px 0 0;font-weight:500;font-style:italic;color:' . MAIL_GOLD_TEXT . ';">&ldquo;' . mailEsc($form['quote']) . '.&rdquo;</p>'
        . '<p style="margin:12px auto 0;max-width:460px;font-size:16px;line-height:1.6;">' . mailEsc($form['intro']) . '</p>'
        . '</td></tr>'
        . '<tr><td style="padding:8px 32px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">' . $body . '</table></td></tr>'
        . '<tr><td style="padding:0 32px 36px;"><p style="margin:0;padding:12px 16px;border-left:3px solid ' . MAIL_GOLD_LIGHT . ';border-radius:0 12px 12px 0;background:' . MAIL_SURFACE . ';font-size:14px;color:' . MAIL_MUTED . ';">Sent from the Shalento Medical Journey website. This enquiry contains personal data; handle it in line with the Privacy Notice.</p></td></tr>'
        . '</table></body></html>';

    return [
        'subject' => $form['subject'] . ($name !== '' ? ' — ' . $name : ''),
        'html' => $html,
        'text' => trim($text),
    ];
}
