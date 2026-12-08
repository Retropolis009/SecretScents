<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: same-origin');
function respond($data, int $status=200): void { http_response_code($status); echo encode($data); exit; }
try {
    $method = $_SERVER['REQUEST_METHOD']; $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); $body=[];
    if (in_array($method,['POST','PUT','PATCH','DELETE'],true)) {
        $origin=$_SERVER['HTTP_ORIGIN'] ?? ''; $host=strtolower($_SERVER['HTTP_HOST'] ?? '');
        if ($origin !== '') { $u=parse_url($origin); $originHost=strtolower(($u['host'] ?? '') . (isset($u['port']) ? ':'.$u['port'] : '')); if (!$u || !in_array($u['scheme'] ?? '',['http','https'],true) || $originHost !== $host) fail('Invalid request origin or content type.',403); }
        if (($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site' || !preg_match('~^application/json(?:\s*;|$)~i',$_SERVER['CONTENT_TYPE'] ?? '')) fail('Invalid request origin or content type.',403);
    }
    $admin = str_starts_with($path,'/api/admin/') && $path !== '/api/admin/login';
    if ($admin) $sessionHash=adminHash();
    if (in_array($method,['POST','PUT','PATCH','DELETE'],true)) {
        $limit=$path === '/api/admin/restore' ? 100*1024*1024 : 15*1024*1024;
        if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0)>$limit) fail('Request too large.',413);
        $raw=file_get_contents('php://input',false,null,0,$limit+1); if (strlen($raw)>$limit) fail('Request too large.',413);
        $body=json_decode($raw,true); if (!is_array($body) || json_last_error() !== JSON_ERROR_NONE) fail('Invalid JSON.');
    }
    if ($path === '/api/admin/login' && $method === 'POST') {
        checkRate('login',10); $email=strtolower(trim(is_string($body['email'] ?? null) ? $body['email'] : '')); $password=$body['password'] ?? '';
        if (!is_string($password) || strlen($password)>1024) fail('Invalid credentials.');
        $a=row('SELECT email,password_hash FROM admins WHERE email=?',[$email]);
        if (!$a || !verifyAdminPassword($password,$a['password_hash'])) fail('Invalid email or password.',401);
        if (passwordNeedsUpgrade($a['password_hash'])) sql('UPDATE admins SET password_hash=? WHERE email=? AND password_hash=?',[passwordForStorage($password),$email,$a['password_hash']]);
        $token=bin2hex(random_bytes(32)); sql("INSERT INTO sessions(token_hash,expires_at) VALUES(?,UTC_TIMESTAMP(6)+INTERVAL 12 HOUR)",[hash('sha256',$token)]);
        setcookie('ss_session',$token,['expires'=>time()+43200,'path'=>'/','secure'=>getenv('APP_ENV') === 'production','httponly'=>true,'samesite'=>'Strict']); respond(['email'=>$email]);
    }
    if ($path === '/api/admin/session' && $method === 'GET') { $a=row('SELECT email FROM admins WHERE id=1'); respond(['email'=>$a['email']]); }
    if ($path === '/api/admin/logout' && $method === 'POST') { sql('DELETE FROM sessions WHERE token_hash=?',[$sessionHash]); setcookie('ss_session','',['expires'=>time()-3600,'path'=>'/','secure'=>getenv('APP_ENV') === 'production','httponly'=>true,'samesite'=>'Strict']); respond(['ok'=>true]); }
    if ($path === '/api/products' && $method === 'GET') respond(decodedRows("SELECT p.*, (SELECT count(*) FROM reviews r WHERE r.product_id=p.id) AS review_count, (SELECT COALESCE(ROUND(AVG(r.rating),1),0) FROM reviews r WHERE r.product_id=p.id) AS review_average, (SELECT JSON_OBJECT('name',r.name,'body',r.body,'rating',r.rating) FROM reviews r WHERE r.product_id=p.id ORDER BY r.date DESC LIMIT 1) AS latest_review FROM products p ORDER BY p.id"));
    if ($path === '/api/admin/products' && $method === 'POST') { insertProduct($body); respond(['ok'=>true],201); }
    if (preg_match('~^/api/admin/products/([^/]+)$~',$path,$m)) {
        $id=rawurldecode($m[1]);
        if ($method === 'PUT') { $body['id']=$id; $v=productValues($body); $id=array_shift($v); $v[]=$id; if (sql('UPDATE products SET name=?,family=?,notes=?,price=?,tag=?,tags=?,type=?,shade=?,image=?,images=?,description=? WHERE id=?',$v)->rowCount() === 0) fail('Product not found.',404); respond(['ok'=>true]); }
        if ($method === 'DELETE') { sql('DELETE FROM products WHERE id=?',[$id]); respond(['ok'=>true]); }
    }
    if ($path === '/api/delivery-cities' && $method === 'GET') respond(decodedRows('SELECT id,name,fee FROM delivery_cities WHERE active=true ORDER BY name'));
    if ($path === '/api/admin/delivery-cities' && $method === 'GET') respond(decodedRows('SELECT id,name,fee,active FROM delivery_cities ORDER BY name'));
    if ($path === '/api/admin/delivery-cities' && $method === 'POST') {
        $name=$body['name'] ?? null; $fee=$body['fee'] ?? null;
        if (!text($name,100,true) || !preg_match("/^[\\p{L}\\p{M} .'-]+$/u",trim($name)) || !integer($fee,0,1000000)) fail('Enter a valid Pakistani city name and delivery charge.');
        $id=uuid(); try { sql('INSERT INTO delivery_cities(id,name,fee,active) VALUES(?,?,?,true)',[$id,trim($name),$fee]); } catch (PDOException $e) { if (($e->errorInfo[1] ?? null) === 1062) fail('This city already exists.'); throw $e; } respond(['id'=>$id],201);
    }
    if (preg_match('~^/api/admin/delivery-cities/([^/]+)$~',$path,$m)) {
        $id=rawurldecode($m[1]);
        if ($method === 'PATCH') { if (!integer($body['fee'] ?? null,0,1000000) || !is_bool($body['active'] ?? null)) fail('Enter a valid delivery charge and status.'); if (sql('UPDATE delivery_cities SET fee=?,active=? WHERE id=?',[$body['fee'],$body['active'],$id])->rowCount() === 0) fail('City not found.',404); respond(['ok'=>true]); }
        if ($method === 'DELETE') { if (sql('DELETE FROM delivery_cities WHERE id=?',[$id])->rowCount() === 0) fail('City not found.',404); respond(['ok'=>true]); }
    }
    if ($path === '/api/checkout-settings' && $method === 'GET') respond(publicCheckoutSettings(checkoutSettings()));
    if ($path === '/api/admin/checkout-settings' && $method === 'GET') respond(checkoutSettings());
    if ($path === '/api/admin/checkout-settings' && $method === 'PUT') {
        foreach (['checkout_message','success_message','transfer_instructions'] as $key) if (isset($body[$key]) && is_string($body[$key])) $body[$key] = trim($body[$key]);
        if (!validCheckoutSettings($body)) fail('Check the checkout text and add transfer instructions before enabling online transfer.');
        saveCheckoutSettings($body); respond(['ok'=>true]);
    }
    if ($path === '/api/store-profile' && $method === 'GET') respond(row('SELECT tiktok,instagram,facebook,whatsapp FROM store_profile WHERE id=1'));
    if ($path === '/api/admin/store-profile' && $method === 'PUT') { foreach (['tiktok','instagram','facebook','whatsapp'] as $key) if (isset($body[$key]) && is_string($body[$key])) $body[$key]=trim($body[$key]); if (!validProfile($body)) fail('Use valid HTTPS links for TikTok, Instagram, Facebook and a chat.whatsapp.com group.'); saveProfile($body); respond(['ok'=>true]); }
    if ($path === '/api/admin/promotions' && $method === 'GET') respond(decodedRows('SELECT * FROM promotions ORDER BY code'));
    if ($path === '/api/admin/promotions' && $method === 'POST') { $code=code($body['code'] ?? ''); if (!preg_match('/^[A-Z0-9_-]{3,30}$/D',$code)) fail('Use 3–30 letters, numbers, hyphens or underscores for the code.'); try { sql('INSERT INTO promotions(code,percent,discount_type,discount_value,starts_at,ends_at,min_subtotal,max_discount,usage_limit,active) VALUES(?,?,?,?,?,?,?,?,?,true)',promotionValues($code,$body)); } catch (PDOException $e) { if (($e->errorInfo[1] ?? null) === 1062) fail('That promotion code already exists.'); throw $e; } respond(['ok'=>true],201); }
    if (preg_match('~^/api/admin/promotions/([^/]+)$~',$path,$m)) {
        $code=code(rawurldecode($m[1]));
        if ($method === 'PUT') { $v=promotionValues($code,$body); array_shift($v); $v[]=$code; if (sql('UPDATE promotions SET percent=?,discount_type=?,discount_value=?,starts_at=?,ends_at=?,min_subtotal=?,max_discount=?,usage_limit=? WHERE code=?',$v)->rowCount() === 0) fail('Promotion not found.',404); respond(['ok'=>true]); }
        if ($method === 'PATCH') { if (!is_bool($body['active'] ?? null)) fail('Invalid promotion status.'); if (sql('UPDATE promotions SET active=? WHERE code=?',[$body['active'],$code])->rowCount() === 0) fail('Promotion not found.',404); respond(['ok'=>true]); }
        if ($method === 'DELETE') { sql('DELETE FROM promotions WHERE code=?',[$code]); respond(['ok'=>true]); }
    }
    if ($path === '/api/checkout/quote' && $method === 'POST') { checkRate('public',60); respond(quote($body['items'] ?? null,$body['promoCode'] ?? '',$body['cityId'] ?? null)); }
    if ($path === '/api/orders' && $method === 'POST') {
        checkRate('public',60);
        if (!text($body['customer'] ?? null,150,true) || !text($body['email'] ?? null,254,true) || !preg_match('/^\S+@\S+\.\S+$/D',$body['email']) || !text($body['phone'] ?? null,25,true) || !preg_match('/^[+0-9 ()-]{7,25}$/D',$body['phone']) || !text($body['address'] ?? null,1000,true) || !text($body['postalCode'] ?? '',20) || !text($body['orderNote'] ?? '',1000) || !in_array($body['paymentMethod'] ?? '', ['cod','transfer'], true) || !integer($body['expectedTotal'] ?? null,0,2147483647)) fail('Please check your contact and delivery details.');
        $result=transaction(function () use ($body) {
            $transfer = $body['paymentMethod'] === 'transfer';
            $settings = checkoutSettings($transfer);
            if ($transfer) {
                $version = $body['transferVersion'] ?? '';
                if (!$settings['transfer_enabled'] || !text($settings['transfer_instructions'], 4000, true)) fail('Online transfer is not available. Please refresh checkout.');
                if (!is_string($version) || !hash_equals(hash('sha256', $settings['transfer_instructions']), $version)) fail('Transfer instructions have changed. Please refresh checkout before ordering.');
            }
            $q=quote($body['items'] ?? null,$body['promoCode'] ?? '',$body['cityId'] ?? null,true);
            if ($q['total'] !== $body['expectedTotal']) fail('Your order total has changed. Please review your updated total.');
            $id='SC-'.strtoupper(bin2hex(random_bytes(6)));
            sql('INSERT INTO orders(id,customer,email,phone,address,city,postal_code,order_note,payment_method,items,total,status,subtotal,discount,promo_code,delivery_fee) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[$id,trim($body['customer']),trim($body['email']),trim($body['phone']),trim($body['address']),$q['city'],trim($body['postalCode'] ?? ''),trim($body['orderNote'] ?? ''),$transfer ? 'Online transfer' : 'Cash on delivery',encode($q['items']),$q['total'],'New',$q['subtotal'],$q['discount'],$q['promoCode'],$q['deliveryFee']]);
            if ($q['promoCode'] !== '') sql('UPDATE promotions SET used_count=used_count+1 WHERE code=?',[$q['promoCode']]);
            return array_merge(['id'=>$id,'paymentMethod'=>$transfer ? 'Online transfer' : 'Cash on delivery','transferInstructions'=>$transfer ? $settings['transfer_instructions'] : '', 'successMessage'=>$settings['success_message']],$q);
        }); respond($result,201);
    }
    if (preg_match('~^/api/products/([^/]+)/reviews$~',$path,$m)) {
        $id=rawurldecode($m[1]);
        if ($method === 'GET') { if (!row('SELECT id FROM products WHERE id=?',[$id])) fail('Product not found.',404); respond(decodedRows('SELECT id,product_id,name,rating,body,date FROM reviews WHERE product_id=? ORDER BY date DESC LIMIT 100',[$id])); }
        if ($method === 'POST') { checkRate('public',60); if (!text($body['name'] ?? null,80,true) || !integer($body['rating'] ?? null,1,5) || !text($body['body'] ?? null,1000,true)) fail('Please enter your name, a rating and a review (up to 1,000 characters).'); if (!row('SELECT id FROM products WHERE id=?',[$id])) fail('Product not found.',404); sql('INSERT INTO reviews(id,product_id,name,rating,body) VALUES(?,?,?,?,?)',[uuid(),$id,trim($body['name']),$body['rating'],trim($body['body'])]); respond(['ok'=>true],201); }
    }
    if ($path === '/api/admin/reviews' && $method === 'GET') respond(decodedRows('SELECT reviews.*,products.name AS product_name FROM reviews JOIN products ON products.id=reviews.product_id ORDER BY reviews.date DESC LIMIT 500'));
    if (preg_match('~^/api/admin/reviews/([^/]+)$~',$path,$m) && $method === 'DELETE') { sql('DELETE FROM reviews WHERE id=?',[rawurldecode($m[1])]); respond(['ok'=>true]); }
    if ($path === '/api/admin/orders' && $method === 'GET') respond(decodedRows('SELECT * FROM orders ORDER BY date DESC'));
    if (preg_match('~^/api/admin/orders/([^/]+)$~',$path,$m) && $method === 'PATCH') { if (!in_array($body['status'] ?? null,['New','Processing','Fulfilled','Cancelled'],true)) fail('Invalid status.'); if (sql('UPDATE orders SET status=? WHERE id=?',[$body['status'],rawurldecode($m[1])])->rowCount() === 0) fail('Order not found.',404); respond(['ok'=>true]); }
    if ($path === '/api/admin/backup' && $method === 'GET') respond(['version'=>6,'checkout_settings'=>checkoutSettings(),'products'=>decodedRows('SELECT * FROM products ORDER BY id'),'orders'=>decodedRows('SELECT * FROM orders ORDER BY date DESC'),'reviews'=>decodedRows('SELECT * FROM reviews ORDER BY date DESC'),'promotions'=>decodedRows('SELECT * FROM promotions ORDER BY code'),'cities'=>decodedRows('SELECT * FROM delivery_cities ORDER BY name'),'profile'=>row('SELECT tiktok,instagram,facebook,whatsapp FROM store_profile WHERE id=1')]);
    if ($path === '/api/admin/restore' && $method === 'POST') { try { restore($body); } catch (PDOException $e) { if (in_array($e->errorInfo[1] ?? null, [1062, 1264, 1406, 1451, 1452, 3819], true)) fail('Invalid backup.'); throw $e; } respond(['ok'=>true]); }
    fail('Not found.',404);
} catch (HttpError $e) { respond(['error'=>$e->getMessage()],$e->status); }
catch (Throwable $e) { error_log((string)$e); respond(['error'=>'Server error. Please try again.'],500); }
