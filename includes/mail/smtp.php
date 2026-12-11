<?php
// Minimal SMTP sender (STARTTLS + AUTH LOGIN) for Brevo's relay. Returns true on success, false on any failure (logged).
declare(strict_types=1);

function smtpSend(array $c, string $to, string $toName, string $replyTo, string $replyName, string $subject, string $html, string $text): bool
{
    $clean = static fn(string $s): string => trim(preg_replace('/[\r\n]+/', ' ', $s));
    $enc = static fn(string $s): string => '=?UTF-8?B?' . base64_encode($clean($s)) . '?=';
    $addr = static fn(string $e, string $n): string => $enc($n) . ' <' . $clean($e) . '>';

    $fp = @stream_socket_client('tcp://' . $c['smtp_host'] . ':' . ($c['smtp_port'] ?? 587), $errno, $err, 15);
    if (!$fp) { error_log("SMTP connect failed: $err"); return false; }
    stream_set_timeout($fp, 15);

    // Reads a (possibly multi-line) reply and checks its code
    $last = '';
    $expect = static function (string $code) use ($fp, &$last): bool {
        do { $line = fgets($fp, 1024); } while ($line !== false && ($line[3] ?? '') === '-');
        $last = $line === false ? 'no reply (timeout/closed)' : trim($line);
        return $line !== false && str_starts_with($line, $code);
    };
    $cmd = static function (string $line, string $code) use ($fp, $expect): bool {
        fwrite($fp, $line . "\r\n");
        return $expect($code);
    };

    $cc = array_filter(array_map('trim', (array) ($c['cc'] ?? [])));
    $boundary = bin2hex(random_bytes(12));
    $headers = [
        'From: ' . $addr($c['from_email'], $c['from_name'] ?? 'Shalento Website'),
        'To: ' . $addr($to, $toName),
        ...($cc ? ['Cc: ' . implode(', ', array_map(static fn($e) => '<' . $clean($e) . '>', $cc))] : []),
        'Reply-To: ' . $addr($replyTo, $replyName),
        'Subject: ' . $enc($subject),
        'Date: ' . date('r'),
        'Message-ID: <' . bin2hex(random_bytes(8)) . '@' . substr(strrchr($c['from_email'], '@'), 1) . '>',
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
    ];
    $body = "--$boundary\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
        . "--$boundary\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html))
        . "--$boundary--";

    $ok = $expect('220')
        && $cmd('EHLO shalento', '250')
        && $cmd('STARTTLS', '220')
        && stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)
        && $cmd('EHLO shalento', '250')
        && $cmd('AUTH LOGIN', '334')
        && $cmd(base64_encode($c['smtp_user']), '334')
        && $cmd(base64_encode($c['smtp_pass']), '235')
        && $cmd('MAIL FROM:<' . $clean($c['from_email']) . '>', '250')
        && $cmd('RCPT TO:<' . $clean($to) . '>', '250')
        && array_reduce($cc, static fn($ok, $e) => $ok && $cmd('RCPT TO:<' . $clean($e) . '>', '250'), true)
        && $cmd('DATA', '354')
        && $cmd(implode("\r\n", $headers) . "\r\n\r\n" . preg_replace('/^\./m', '..', $body) . "\r\n.", '250');
    if (!$ok) error_log('SMTP send failed, last server reply: ' . $last);
    @fwrite($fp, "QUIT\r\n");
    fclose($fp);
    return $ok;
}
