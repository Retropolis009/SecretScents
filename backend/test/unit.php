<?php
declare(strict_types=1);
require __DIR__ . '/../lib.php';
function check(bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); }
function rejects(callable $f): bool { try { $f(); return false; } catch (HttpError $e) { return $e->status === 400; } }
check(text(str_repeat('ع',100),100), 'Unicode text incorrectly counted as bytes');
check(!text(str_repeat('ع',101),100), 'Overlong Unicode text accepted');
$p=['id'=>'p','name'=>'Name','family'=>'Fresh','notes'=>'Citrus','description'=>'A scent','price'=>1000,'type'=>'Fresh','images'=>[]];
$v=productValues($p); check($v[11]==='A scent','Description not included');
check(rejects(fn()=>productValues(array_merge($p,['price'=>-1]))),'Invalid price accepted');
check(rejects(fn()=>productValues(array_merge($p,['description'=>str_repeat('x',2001)]))),'Invalid description accepted');
check(rejects(fn()=>productValues(array_merge($p,['images'=>['javascript:alert(1)']]))),'Invalid image accepted');
check(sqlDate('2024-01-01T12:45:00+05:00') === '2024-01-01 07:45:00.000000', 'Timezone conversion failed');
$percent=promotionValues('TEST',['percent'=>20]);check($percent[1]===20 && $percent[3]===20,'Legacy percentage invalid');
$flat=promotionValues('FLAT',['discount_type'=>'flat','discount_value'=>500]);check($flat[1]===null && $flat[3]===500,'Flat discount invalid');
check(rejects(fn()=>promotionValues('TEST',['discount_type'=>'percent','discount_value'=>101])),'Invalid discount accepted');
check(rejects(fn()=>promotionValues('TEST',['discount_value'=>10,'starts_at'=>'2026-12-10T00:00:00Z','ends_at'=>'2026-12-01T00:00:00Z'])),'Invalid dates accepted');
$profile=['tiktok'=>'https://tiktok.com/@a','instagram'=>'https://instagram.com/a','facebook'=>'','whatsapp'=>'https://chat.whatsapp.com/a'];
check(validProfile($profile),'Valid profile rejected');$profile['instagram']='https://instagram.com.evil.example/';check(!validProfile($profile),'Invalid host accepted');
$settings=['checkout_message'=>'Welcome','success_message'=>'Thank you','transfer_enabled'=>true,'transfer_instructions'=>"Bank\nAccount"];
check(validCheckoutSettings($settings),'Valid checkout settings rejected');
check(!validCheckoutSettings(array_merge($settings,['transfer_instructions'=>'  '])),'Enabled transfer without instructions accepted');
check(validCheckoutSettings(array_merge($settings,['transfer_enabled'=>false,'transfer_instructions'=>''])),'Disabled transfer should allow empty instructions');
check(!validCheckoutSettings(array_merge($settings,['transfer_enabled'=>1])),'Non-boolean transfer flag accepted');
check(!validCheckoutSettings(array_merge($settings,['checkout_message'=>str_repeat('x',2001)])),'Overlong checkout message accepted');
check(publicCheckoutSettings($settings)['transfer_version']===hash('sha256', $settings['transfer_instructions']),'Transfer version mismatch');
check(publicCheckoutSettings(array_merge($settings,['transfer_enabled'=>false]))['transfer_instructions']==='','Disabled instructions exposed');
$legacy='0123456789abcdef0123456789abcdef:e11d84370437e946801cf04dc2e60f9d56c696beffe896092cee0e389d23d783195c0103895cb13101e58702b2d8eb62e38a7baa5bcfd17e4469a9dddd710ca8';
check(verifyAdminPassword('test-password',$legacy),'Node scrypt password incompatible');check(!verifyAdminPassword('wrong',$legacy),'Wrong password accepted');
check(verifyAdminPassword('test-password',password_hash('test-password',PASSWORD_DEFAULT)),'PHP password incompatible');
$long=str_repeat('a',72).'a'; $other=str_repeat('a',72).'b'; $hash=passwordForStorage($long);
check(verifyAdminPassword($long,$hash) && !verifyAdminPassword($other,$hash),'Long passwords were truncated');
echo "PHP unit checks passed\n";
