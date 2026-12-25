<?php
declare(strict_types=1);
require dirname(__DIR__) . '/lib.php';

const EVENTS = [
    'chat_opened', 'chat_started', 'message_sent', 'product_identified', 'product_viewed', 'product_recommended',
    'enquiry_cta_clicked', 'enquiry_started', 'enquiry_submitted', 'lead_generated', 'chat_error',
];

$body = read_request(5000);
$event = text_field($body, 'event', 40);
if (!in_array($event, EVENTS, true)) {
    respond(400, ['ok' => false]);
}
rate_limit('events', 60);
$conversation = preg_replace('/[^0-9a-f-]/i', '', text_field($body, 'conversationId', 36));
$product = preg_replace('/[^a-z0-9-]/i', '', text_field($body, 'productId', 80));
site_log("chat event=$event conversation=$conversation product=$product");
respond(200, ['ok' => true]);
