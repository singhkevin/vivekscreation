<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

$body = read_request();
$name = text_field($body, 'name', 120);
$company = text_field($body, 'companyName', 160);
$category = text_field($body, 'category', 120);
$phone = text_field($body, 'phone', 40);
$email = text_field($body, 'email', 160);
$message = text_field($body, 'message', 2000);
$leadSource = text_field($body, 'leadSource', 40) ?: 'website_form';
$conversationId = text_field($body, 'conversationId', 80);
$conversationSummary = text_field($body, 'conversationSummary', 2000);
$productId = text_field($body, 'productId', 80);
$productName = text_field($body, 'productName', 160);

if ($name === '' || $phone === '' || $email === '' || $message === '') {
    respond(400, ['error' => 'Missing required fields']);
}
rate_limit('contact', 10);

$fromChat = $leadSource === 'ai_chatbot';
$na = fn (string $value): string => $value === '' ? 'N/A' : $value;

$text = "Name: $name
Email: $email
Phone: $phone
Company: {$na($company)}
Category: {$na($category)}
Product: {$na($productName)}
Product ID: {$na($productId)}
Lead source: $leadSource
Conversation ID: {$na($conversationId)}
Message: $message

Conversation summary:
{$na($conversationSummary)}
";

$delivered = deliver(
    fn () => send_to_sheet(env('GOOGLE_APPS_SCRIPT_URL'), [
        'name' => $name,
        'company' => $company,
        'requirement' => $category ?: $productName,
        'phone' => $phone,
        'email' => $email,
        'message' => $message,
        'formName' => $fromChat ? 'AI Chatbot' : 'Inquiry Form',
        'sourceWebsite' => "Vivek's Creation",
        'pageUrl' => $_SERVER['HTTP_REFERER'] ?? 'Contact Page',
        'leadSource' => $leadSource,
        'conversationId' => $conversationId,
        'conversationSummary' => $conversationSummary,
        'productId' => $productId,
        'productName' => $productName,
    ]),
    fn () => send_mail(
        "Vivek's Creation",
        '',
        'vivek@vivekscreation.com',
        ($fromChat ? 'New Chatbot Lead: ' : 'New Lead: ') . $name,
        $text,
        $email,
        $name
    )
);

$delivered ? respond(200, ['success' => true]) : respond(500, ['error' => 'Server error']);
