<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
class HttpError extends RuntimeException { public int $status; public function __construct(string $message, int $status = 400) { parent::__construct($message); $this->status = $status; } }
function fail(string $message, int $status = 400): void { throw new HttpError($message, $status); }
function text($v, int $max, bool $required = false): bool {
    if (!is_string($v) || ($required && trim($v) === '') || strlen($v) > $max * 4) return false;
    if (strlen($v) <= $max) return true;
    $length = preg_match_all('/./us', $v);
    return $length !== false && $length <= $max;
}
function integer($v, int $min, int $max): bool { return is_int($v) && $v >= $min && $v <= $max; }
function productValues(array $p): array {
    $images = $p['images'] ?? (!empty($p['image']) ? [$p['image']] : []); $tags = $p['tags'] ?? [];
    if (!text($p['id'] ?? null,100,true) || !text($p['name'] ?? null,200,true) || !text($p['family'] ?? null,150) || !text($p['notes'] ?? null,500) || !text($p['description'] ?? '',2000) || !integer($p['price'] ?? null,0,100000000) || !text($p['type'] ?? null,100) || !text($p['tag'] ?? '',100) || !text($p['shade'] ?? '',100) || !is_array($tags) || count($tags)>20 || !is_array($images) || count($images)>5) fail('Invalid product details or image.');
    foreach ($tags as $tag) if (!text($tag,50,true)) fail('Invalid product details or image.');
    foreach ($images as $image) if (!is_string($image) || strlen($image)>2100000 || !preg_match('~^data:image/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$~i', $image)) fail('Invalid product details or image.');
    return [$p['id'],trim($p['name']),$p['family'],$p['notes'],$p['price'],$p['tag'] ?? '',encode($tags),$p['type'],($p['shade'] ?? '') ?: 'one',$images[0] ?? '',encode($images),$p['description'] ?? ''];
}
function insertProduct(array $p): void { sql('INSERT INTO products(id,name,family,notes,price,tag,tags,type,shade,image,images,description) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',productValues($p)); }
function promotionValues(string $code, array $p): array {
    $type = $p['discount_type'] ?? 'percent'; $value = $p['discount_value'] ?? $p['percent'] ?? null; $min = $p['min_subtotal'] ?? 0; $max = $p['max_discount'] ?? null; $limit = $p['usage_limit'] ?? null; $start = $p['starts_at'] ?? null; $end = $p['ends_at'] ?? null;
    if (!in_array($type,['percent','flat'],true) || !integer($value,1,$type === 'percent' ? 100 : 100000000) || !integer($min,0,100000000) || ($max !== null && !integer($max,1,100000000)) || ($limit !== null && !integer($limit,1,10000000)) || ($start !== null && (!is_string($start) || strtotime($start) === false)) || ($end !== null && (!is_string($end) || strtotime($end) === false)) || ($start && $end && strtotime($start)>=strtotime($end))) fail('Check the discount, limits and start/end dates.');
    return [$code,$type === 'percent' ? $value : null,$type,$value,sqlDate($start),sqlDate($end),$min,$max,$limit];
}
function code($v): string { return strtoupper(trim(is_string($v) ? $v : '')); }
function validProfile($p): bool {
    $hosts = ['tiktok'=>['tiktok.com'],'instagram'=>['instagram.com'],'facebook'=>['facebook.com','fb.com'],'whatsapp'=>['chat.whatsapp.com']];
    if (!is_array($p)) return false;
    foreach ($hosts as $field=>$allowed) {
        $v = $p[$field] ?? null; if (!text($v,500)) return false; if ($v === '') continue;
        $u = parse_url($v); if (!$u || strtolower($u['scheme'] ?? '') !== 'https' || isset($u['user']) || isset($u['pass']) || empty($u['host'])) return false;
        $host = strtolower($u['host']); $ok = false;
        foreach ($allowed as $domain) if ($host === $domain || str_ends_with($host,'.'.$domain)) $ok = true;
        if (!$ok) return false;
    }
    return true;
}
function quote($items, $promoCode, $cityId, bool $lock = false): array {
    if (!is_array($items) || count($items)<1 || count($items)>100 || !is_string($cityId)) fail('Please check your cart.');
    $city = row('SELECT id,name,fee FROM delivery_cities WHERE id=? AND active=true',[$cityId]);
    if (!$city) fail('Please select an available delivery city.');
    $seen=[]; $snapshot=[]; $subtotal=0;
    foreach ($items as $item) {
        if (!is_array($item) || !text($item['id'] ?? null,100,true) || !integer($item['qty'] ?? null,1,100) || isset($seen[$item['id']])) fail('Please check your cart.');
        $seen[$item['id']] = true; $p = row('SELECT id,name,price FROM products WHERE id=?',[$item['id']]);
        if (!$p) fail('One or more products are no longer available.');
        $p['price'] = (int)$p['price']; $p['qty'] = $item['qty']; $snapshot[]=$p; $subtotal += $p['price'] * $p['qty'];
    }
    if ($subtotal > 2146000000) fail('Order total is too large.');
    $promoCode = code($promoCode); $discount=0;
    if ($promoCode !== '') {
        if (!preg_match('/^[A-Z0-9_-]{3,30}$/D',$promoCode)) fail('Invalid promotion code.');
        $p = row('SELECT * FROM promotions WHERE code=? AND active=true AND (starts_at IS NULL OR starts_at<=now()) AND (ends_at IS NULL OR ends_at>now()) AND (usage_limit IS NULL OR used_count<usage_limit)' . ($lock ? ' FOR UPDATE' : ''), [$promoCode]);
        if (!$p) fail('This promotion code is invalid, expired or unavailable.');
        if ($subtotal < (int)$p['min_subtotal']) fail('This code requires a minimum subtotal of Rs. '.$p['min_subtotal'].'.');
        $discount = $p['discount_type'] === 'flat' ? (int)$p['discount_value'] : (int)round($subtotal * (int)$p['discount_value'] / 100);
        if ($p['max_discount'] !== null) $discount = min($discount,(int)$p['max_discount']);
        $discount = min($discount,$subtotal);
    }
    return ['items'=>$snapshot,'subtotal'=>$subtotal,'discount'=>$discount,'deliveryFee'=>(int)$city['fee'],'city'=>$city['name'],'total'=>$subtotal-$discount+(int)$city['fee'],'promoCode'=>$promoCode];
}
function checkRate(string $kind, int $limit): void {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $bucket=hash('sha256',$kind.'|'.$ip);
    sql("INSERT INTO rate_limits(bucket,attempts,expires_at) VALUES(?,1,UTC_TIMESTAMP(6)+INTERVAL 15 MINUTE) ON DUPLICATE KEY UPDATE attempts=IF(expires_at<=UTC_TIMESTAMP(6),1,attempts+1), expires_at=IF(expires_at<=UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL 15 MINUTE,expires_at)",[$bucket]);
    $r = row('SELECT attempts FROM rate_limits WHERE bucket=?', [$bucket]);
    if ((int)$r['attempts']>$limit) fail('Too many requests. Please try again later.',429);
    if (random_int(1,1000) === 1) sql('DELETE FROM rate_limits WHERE expires_at < now()');
}
function verifyAdminPassword(string $password, string $hash): bool {
    if (preg_match('/^([a-f0-9]{32}):([a-f0-9]{128})$/D', $hash, $m)) {
        if (!function_exists('sodium_crypto_pwhash_scryptsalsa208sha256')) throw new RuntimeException('The sodium extension is required to verify legacy admin passwords.');
        $actual = sodium_crypto_pwhash_scryptsalsa208sha256(64, $password, $m[1], 524288, 16777216);
        return hash_equals($m[2], bin2hex($actual));
    }
    if (str_starts_with($hash, 'sc1$')) return password_verify(hash('sha256', $password), substr($hash, 4));
    return password_verify($password, $hash);
}
function adminHash(): string {
    $token=$_COOKIE['ss_session'] ?? '';
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D',$token)) fail('Please sign in.',401);
    $hash=hash('sha256',$token);
    if (!row('SELECT token_hash FROM sessions WHERE token_hash=? AND expires_at>now()',[$hash])) fail('Session expired. Please sign in.',401);
    return $hash;
}
function saveProfile(array $p): void { sql('UPDATE store_profile SET tiktok=?,instagram=?,facebook=?,whatsapp=? WHERE id=1',[$p['tiktok'],$p['instagram'],$p['facebook'],$p['whatsapp']]); }
function validCheckoutSettings($settings): bool {
    return is_array($settings) && text($settings['checkout_message'] ?? null, 2000)
        && text($settings['success_message'] ?? null, 2000)
        && is_bool($settings['transfer_enabled'] ?? null)
        && text($settings['transfer_instructions'] ?? null, 4000)
        && (!$settings['transfer_enabled'] || trim($settings['transfer_instructions']) !== '');
}
function checkoutSettings(bool $lock = false): array {
    $settings = row('SELECT checkout_message,success_message,transfer_enabled,transfer_instructions FROM checkout_settings WHERE id=1' . ($lock ? ' FOR UPDATE' : ''));
    if (!$settings) throw new RuntimeException('Checkout settings are missing; run the database migration.');
    $settings['transfer_enabled'] = (bool)$settings['transfer_enabled'];
    return $settings;
}
function publicCheckoutSettings(array $settings): array {
    return [
        'checkout_message' => $settings['checkout_message'],
        'transfer_enabled' => $settings['transfer_enabled'],
        'transfer_instructions' => $settings['transfer_enabled'] ? $settings['transfer_instructions'] : '',
        'transfer_version' => $settings['transfer_enabled'] ? hash('sha256', $settings['transfer_instructions']) : '',
    ];
}
function saveCheckoutSettings(array $settings): void {
    sql('UPDATE checkout_settings SET checkout_message=?,success_message=?,transfer_enabled=?,transfer_instructions=? WHERE id=1', [
        $settings['checkout_message'], $settings['success_message'], $settings['transfer_enabled'], $settings['transfer_instructions']
    ]);
}
function restore(array $data): void {
    $products=$data['products'] ?? null; $orders=$data['orders'] ?? null; $reviews=$data['reviews'] ?? []; $cities=$data['cities'] ?? null; $promotions=$data['promotions'] ?? null; $profile=$data['profile'] ?? null; $checkout=$data['checkout_settings'] ?? null;
    if (!is_array($products) || count($products)>1000 || !is_array($orders) || count($orders)>10000 || !is_array($reviews) || count($reviews)>10000 || ($cities !== null && (!is_array($cities) || count($cities)>100)) || ($promotions !== null && (!is_array($promotions) || count($promotions)>1000)) || ($profile !== null && !validProfile($profile)) || ($checkout !== null && !validCheckoutSettings($checkout))) fail('Invalid backup.');
    $ids=[];
    foreach ($products as $p) { if (!is_array($p)) fail('Invalid backup.'); productValues($p); if (isset($ids[$p['id']])) fail('Invalid backup.'); $ids[$p['id']]=true; }
    foreach ($orders as $o) {
        if (!is_array($o) || !text($o['id'] ?? null,100,true) || !text($o['customer'] ?? null,1000) || !text($o['email'] ?? null,1000) || !text($o['address'] ?? null,10000) || !is_array($o['items'] ?? null) || count($o['items'])>100 || !integer($o['total'] ?? null,0,2147483647) || !in_array($o['status'] ?? '', ['New','Processing','Fulfilled','Cancelled'],true) || !text($o['date'] ?? null,100,true) || strtotime($o['date'])===false || !integer($o['subtotal'] ?? $o['total'],0,2147483647) || !integer($o['discount'] ?? 0,0,2147483647) || !text($o['promo_code'] ?? '',100) || !integer($o['delivery_fee'] ?? 0,0,2147483647)) fail('Invalid backup.');
        foreach ($o['items'] as $item) if (!is_array($item) || !text($item['name'] ?? null,1000) || !integer($item['qty'] ?? null,1,2147483647) || !integer($item['price'] ?? null,0,2147483647)) fail('Invalid backup.');
        foreach (['phone','city','postal_code','payment_method','order_note'] as $k) if (!text($o[$k] ?? '',10000)) fail('Invalid backup.');
    }
    foreach ($reviews as $r) if (!is_array($r) || !text($r['id'] ?? null,100,true) || !isset($ids[$r['product_id'] ?? '']) || !text($r['name'] ?? null,80) || !integer($r['rating'] ?? null,1,5) || !text($r['body'] ?? null,1000) || !text($r['date'] ?? null,100,true) || strtotime($r['date'])===false) fail('Invalid backup.');
    if ($cities !== null) foreach ($cities as $c) if (!is_array($c) || !text($c['id'] ?? null,100,true) || !text($c['name'] ?? null,100,true) || !integer($c['fee'] ?? null,0,1000000) || !is_bool($c['active'] ?? null)) fail('Invalid backup.');
    if ($promotions !== null) foreach ($promotions as $p) { if (!is_array($p) || !is_string($p['code'] ?? null) || !preg_match('/^[A-Z0-9_-]{3,30}$/D',$p['code']) || !is_bool($p['active'] ?? null) || !integer($p['used_count'] ?? 0,0,2147483647)) fail('Invalid backup.'); promotionValues($p['code'],$p); }
    transaction(function () use ($products,$orders,$reviews,$cities,$promotions,$profile,$checkout) {
        sql('DELETE FROM products'); sql('DELETE FROM orders');
        foreach ($products as $p) insertProduct($p);
        foreach ($orders as $o) sql('INSERT INTO orders(id,date,customer,email,address,items,total,status,subtotal,discount,promo_code,phone,city,postal_code,delivery_fee,payment_method,order_note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[$o['id'],sqlDate($o['date']),$o['customer'],$o['email'],$o['address'],encode($o['items']),$o['total'],$o['status'],$o['subtotal'] ?? $o['total'],$o['discount'] ?? 0,$o['promo_code'] ?? '',$o['phone'] ?? '',$o['city'] ?? '',$o['postal_code'] ?? '',$o['delivery_fee'] ?? 0,$o['payment_method'] ?? '',$o['order_note'] ?? '']);
        foreach ($reviews as $r) sql('INSERT INTO reviews(id,product_id,name,rating,body,date) VALUES(?,?,?,?,?,?)',[$r['id'],$r['product_id'],$r['name'],$r['rating'],$r['body'],sqlDate($r['date'])]);
        if ($cities !== null) { sql('DELETE FROM delivery_cities'); foreach ($cities as $c) sql('INSERT INTO delivery_cities(id,name,fee,active) VALUES(?,?,?,?)',[$c['id'],$c['name'],$c['fee'],$c['active']]); }
        if ($promotions !== null) { sql('DELETE FROM promotions'); foreach ($promotions as $p) sql('INSERT INTO promotions(code,percent,discount_type,discount_value,starts_at,ends_at,min_subtotal,max_discount,usage_limit,active,used_count) VALUES(?,?,?,?,?,?,?,?,?,?,?)',array_merge(promotionValues($p['code'],$p),[$p['active'],$p['used_count'] ?? 0])); }
        if ($profile !== null) saveProfile($profile);
        if ($checkout !== null) saveCheckoutSettings($checkout);
    });
}
