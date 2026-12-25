<?php
// Shared helpers for the form scripts. Not reachable from the web (see .htaccess).
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/PHPMailer/Exception.php';
require_once __DIR__ . '/PHPMailer/PHPMailer.php';
require_once __DIR__ . '/PHPMailer/SMTP.php';

/** Reads the environment variables set in hPanel. The file sits outside public_html. */
function env(string $key, string $default = ''): string
{
    static $vars = null;
    if ($vars === null) {
        $vars = [];
        $root = dirname(__DIR__);
        foreach ([dirname($root) . '/hbuilds/config/.env', $root . '/.builds/config/.env'] as $file) {
            if (!is_readable($file)) {
                continue;
            }
            foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
                if (!preg_match('/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/', $line, $m)) {
                    continue;
                }
                $value = $m[2];
                if (strlen($value) > 1 && ($value[0] === '"' || $value[0] === "'") && $value[-1] === $value[0]) {
                    $quote = $value[0];
                    $value = substr($value, 1, -1);
                    if ($quote === '"') {
                        $value = str_replace(['\\"', '\\$', '\\\\'], ['"', '$', '\\'], $value);
                    }
                }
                $vars[$m[1]] = $value;
            }
            break;
        }
    }
    return isset($vars[$key]) && $vars[$key] !== '' ? $vars[$key] : $default;
}

function respond(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

/** Accepts only POSTs from this site's own pages and returns the decoded JSON body. */
function read_request(int $maxBytes = 200000): array
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        respond(405, ['error' => 'Method not allowed']);
    }
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '')) {
        respond(403, ['error' => 'Forbidden']);
    }
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    $body = $raw !== false && strlen($raw) <= $maxBytes ? json_decode($raw, true) : null;
    if (!is_array($body)) {
        respond(400, ['error' => 'Invalid request']);
    }
    return $body;
}

function text_field(array $body, string $key, int $max): string
{
    $value = $body[$key] ?? '';
    return is_string($value) ? mb_substr(trim(str_replace("\0", '', $value)), 0, $max) : '';
}

/** At most $max requests per visitor address in 10 minutes. */
function rate_limit(string $bucket, int $max): void
{
    $dir = sys_get_temp_dir() . '/site-limits-' . md5(__DIR__);
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    // the CDN puts the visitor's address first in X-Forwarded-For
    $visitor = trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')[0]) ?: ($_SERVER['REMOTE_ADDR'] ?? '');
    $file = @fopen($dir . '/' . md5($bucket . '|' . $visitor), 'c+');
    if (!$file) {
        return;
    }
    flock($file, LOCK_EX);
    $now = time();
    $hits = array_filter(array_map('intval', explode(',', (string) stream_get_contents($file))), fn ($t) => $t > $now - 600);
    $blocked = count($hits) >= $max;
    if (!$blocked) {
        $hits[] = $now;
        ftruncate($file, 0);
        rewind($file);
        fwrite($file, implode(',', $hits));
    }
    fclose($file);
    if ($blocked) {
        header('Retry-After: 600');
        respond(429, ['error' => 'Too many requests. Please try again shortly.']);
    }
}

/** One line per event, outside public_html, without the visitor's details. */
function site_log(string $message): void
{
    $file = dirname(__DIR__, 2) . '/site-forms.log';
    if (@filesize($file) > 2000000) {
        @rename($file, $file . '.old');
    }
    @file_put_contents($file, gmdate('c') . ' ' . preg_replace('/\s+/', ' ', $message) . "\n", FILE_APPEND | LOCK_EX);
}

/** Adds the lead to the Google Sheet through its Apps Script address. */
function send_to_sheet(string $url, array $payload): void
{
    if ($url === '') {
        throw new RuntimeException('sheet address not configured');
    }
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($payload),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true, // Apps Script answers through a redirect
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 20,
    ]);
    $response = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $error = curl_error($curl);
    curl_close($curl);
    $result = is_string($response) ? json_decode($response, true) : null;
    if (!is_array($result) || empty($result['success'])) {
        $detail = $error ?: (is_array($result) ? (string) ($result['error'] ?? 'no success flag') : 'reply was not JSON');
        throw new RuntimeException("sheet HTTP $status: $detail");
    }
}

function send_mail(string $fromName, string $defaultUser, string $to, string $subject, string $text, string $replyTo = '', string $replyName = ''): void
{
    if (env('SMTP_PASS') === '') {
        throw new RuntimeException('SMTP_PASS not configured');
    }
    $user = env('SMTP_USER', $defaultUser);
    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = env('SMTP_HOST', 'smtp.hostinger.com');
    $mail->Port = (int) env('SMTP_PORT', '465');
    $mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
    $mail->SMTPAuth = true;
    $mail->Username = $user;
    $mail->Password = env('SMTP_PASS');
    $mail->Timeout = 15;
    $mail->CharSet = 'UTF-8';
    $mail->setFrom($user, $fromName);
    $mail->addAddress($to);
    if ($replyTo !== '' && PHPMailer::validateAddress($replyTo)) {
        $mail->addReplyTo($replyTo, $replyName);
    }
    $mail->Subject = $subject;
    $mail->Body = $text;
    $mail->send();
}

/** Runs both deliveries; one failing does not stop the other. True when at least one worked. */
function deliver(callable $sheet, callable $mail): bool
{
    $results = [];
    foreach (['email' => $mail, 'sheet' => $sheet] as $name => $send) {
        try {
            $send();
            $results[$name] = 'ok';
        } catch (Throwable $e) {
            $results[$name] = 'FAILED ' . $e->getMessage();
        }
    }
    site_log("enquiry email={$results['email']} sheet={$results['sheet']}");
    return in_array('ok', $results, true);
}
