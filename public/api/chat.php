<?php
// Streams the product assistant's answer. The OpenAI key stays on the server, and so do the
// instructions: the browser only names products, whose text comes from chat-context.json.
declare(strict_types=1);
require __DIR__ . '/lib.php';

const FALLBACK_TEXT = "Sorry, I'm having trouble responding right now. You can still use our enquiry form and our team will be happy to help.";

$body = read_request();
rate_limit('chat', 30);

$context = json_decode((string) file_get_contents(__DIR__ . '/chat-context.json'), true);
$key = env('OPENAI_API_KEY', env('AI_API_KEY'));
if ($key === '' || !is_array($context)) {
    site_log('chat not configured');
    respond(503, ['error' => FALLBACK_TEXT]);
}

$history = [];
foreach (array_slice(is_array($body['messages'] ?? null) ? $body['messages'] : [], -24) as $message) {
    $role = is_array($message) ? ($message['role'] ?? '') : '';
    $text = is_array($message) ? text_field($message, 'text', $role === 'assistant' ? 6000 : 2000) : '';
    if ($text !== '' && in_array($role, ['user', 'assistant'], true)) {
        $history[] = ['role' => $role, 'content' => $text];
    }
}
if (!$history || end($history)['role'] !== 'user') {
    respond(400, ['error' => 'Message is required']);
}

$products = $context['products'];
$ids = is_array($body['productIds'] ?? null) ? array_slice($body['productIds'], 0, 3) : [];
$ids = array_filter($ids, fn ($id) => is_string($id) && isset($products[$id]));
$intent = in_array($body['intent'] ?? null, $context['intents'], true) ? $body['intent'] : 'general_question';
$current = text_field($body, 'currentProductId', 80);
$system = strtr($context['template'], [
    '{{INTENT}}' => $intent,
    '{{CURRENT_PRODUCT_ID}}' => isset($products[$current]) ? $current : 'none',
    '{{PRODUCT_CONTEXT}}' => $ids
        ? implode("\n\n---\n\n", array_map(fn ($id) => $products[$id], $ids))
        : $context['noProducts'],
]);

header('Content-Type: text/event-stream');
header('Cache-Control: no-cache, no-transform');
header('X-Accel-Buffering: no');
header('x-vercel-ai-ui-message-stream: v1'); // the stream format @ai-sdk/react reads
while (ob_get_level() > 0) {
    ob_end_flush();
}

function emit(array $part): void
{
    echo 'data: ' . json_encode($part, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) . "\n\n";
    flush();
}

emit(['type' => 'start']);
if (is_array($body['ui'] ?? null)) {
    emit(['type' => 'data-chatUi', 'data' => $body['ui']]);
}

$buffer = '';
$started = false;
$finished = false;
$problem = '';
$curl = curl_init('https://api.openai.com/v1/chat/completions');
curl_setopt_array($curl, [
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
    CURLOPT_POSTFIELDS => json_encode([
        'model' => preg_replace('~^openai/~', '', env('AI_MODEL', 'gpt-4.1-mini')),
        'stream' => true,
        'messages' => array_merge([['role' => 'system', 'content' => $system]], $history),
    ], JSON_INVALID_UTF8_SUBSTITUTE),
    CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_TIMEOUT => 30,
    CURLOPT_WRITEFUNCTION => function ($curl, string $chunk) use (&$buffer, &$started, &$finished, &$problem): int {
        if (curl_getinfo($curl, CURLINFO_HTTP_CODE) !== 200) {
            $problem .= substr($chunk, 0, 300);
            return strlen($chunk);
        }
        $buffer .= $chunk;
        while (($end = strpos($buffer, "\n")) !== false) {
            $line = trim(substr($buffer, 0, $end));
            $buffer = substr($buffer, $end + 1);
            if ($line === 'data: [DONE]') {
                $finished = true;
            } elseif (str_starts_with($line, 'data: ')) {
                $delta = json_decode(substr($line, 6), true)['choices'][0]['delta']['content'] ?? '';
                if ($delta !== '') {
                    if (!$started) {
                        emit(['type' => 'text-start', 'id' => 'answer']);
                        $started = true;
                    }
                    emit(['type' => 'text-delta', 'id' => 'answer', 'delta' => $delta]);
                }
            }
        }
        return strlen($chunk);
    },
]);
curl_exec($curl);
$status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
$error = curl_error($curl);
curl_close($curl);

if ($started) {
    emit(['type' => 'text-end', 'id' => 'answer']);
}
if (!$finished) {
    $code = json_decode($problem, true)['error']['code'] ?? '';
    site_log("chat FAILED HTTP $status " . ($error ?: $code));
    emit(['type' => 'error', 'errorText' => FALLBACK_TEXT]);
}
emit(['type' => 'finish']);
echo "data: [DONE]\n\n";
flush();
