<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d6025763fbe37f04d88457b514235036c565d9bb41028802ca1d27d1f14bee2b -->

# Türkçe Duyuru Botu

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ef240b891cced6dd7fee1d6494d38e8eb68ee43a133bf2aa4984ff07c9d856a1 -->

Discord sunucularında slash komutuyla başlıklı ve ayraçlı duyuru kartları gönderen bir bottur.

<!-- /coderabbit-ai-generated:v1 -->

## Kurulum

1. Node.js 22.12 veya üstünü kurun ve bu klasörde npm ci çalıştırın.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:faefd4823c51db7dc99b7ccd3071ad4bd5a912f64d5e692f7679f4a63c7df8c6 -->

2. [Discord Developer Portal](https://discord.com/developers/applications) üzerinden bir uygulama ve bot oluşturun. Bot tokenini alın.
3. .env.example dosyasını .env olarak kopyalayın ve DISCORD_TOKEN alanını doldurun. İsterseniz CLIENT_ID alanına uygulamanın **Application ID** değerini yazabilirsiniz; boşsa otomatik alınır. Tokeninizi kimseyle paylaşmayın.

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:aa5c9f8b50a6e7d75f5d54649d48f7ad836166a6013bcdce051192a743ea4a55 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8034b901b74f12c8cbfe4fff1fe4fc5f854036354a26f83a0f163eca89bf072e -->

4. Botu OAuth2 URL Generator ile bot ve applications.commands kapsamlarını seçerek sunucunuza ekleyin. Botun duyuru kanalında **Kanalı Görüntüle**, **Mesaj Gönder** ve **Bağlantı Yerleştir** yetkileri olmalı. Başlıktaki özel emoji farklı bir sunucuya aitse botun emojiye erişimi ve **Harici Emojileri Kullan** yetkisi de gerekir. Herkesi etiketlemek için ayrıca **@everyone, @here ve Tüm Rolleri Etiketle** yetkisi gerekir.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
5. npm run deploy-commands ile komutu kaydedin. Tek bir sunucuda hızlı kurulum için önce .env dosyasında GUILD_ID alanına sunucu kimliğini yazın. Alan boşsa komut global kaydedilir; Discord'da görünmesi zaman alabilir.
6. npm start ile botu çalıştırın. Botun komutları karşılaması için süreç çalışır durumda kalmalıdır.

Komut kaydı, seçilen kapsamda bu uygulamanın mevcut slash komutlarının listesini bu projenin komutlarıyla değiştirir. Sunucu ve global kayıtlar ayrı kapsamlardır.

## Kullanım

Bir sunucuda /duyuru yazın:

- baslik: Embed başlığı (zorunlu).
- mesaj: Duyuru metni (zorunlu).
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cd60a0084cabe04976adb7a6de24f1b2c123b732b894deae0266e79fa2c80bca -->

- herkes: True seçilirse @everyone bildirimi gönderilir (isteğe bağlı, varsayılan kapalı). Başlığa veya mesaja @everyone yazıldığında da bildirim gönderilir.

<!-- /coderabbit-ai-generated:v1 -->
- kanal: Hedef yazı veya duyuru kanalı (isteğe bağlı, varsayılan mevcut kanal).

Komutu kullanan kişinin hedef kanalda **Kanalı Görüntüle** ve **Mesajları Yönet** yetkileri olmalıdır. @everyone için hem kullanıcının hem botun hedef kanalda ilgili etiketleme yetkisi olmalıdır. Komut sonucu yalnızca komutu kullanan kişiye gösterilir.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a2b5865bb3533dbcfae90e73418e34a72925b79254d61a146afc585bf0eb485f -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:964ee0b78e4991b8be69e891f3dfeceff15fcfca1c78cfe233c98c822021fea7 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f42f37d467ecc027f408e5284510fb66ce5e5b1e6955c322352b0516080e1506 -->

Duyurular hareketli megafon emojili başlık, ayraçlar, mesaj ve gönderen kişiyi içeren bir Discord kartı olarak gönderilir. Herkes açıldığında veya başlığa ya da mesaja @everyone yazıldığında bildirim gönderilir. Kullanıcı ve rol etiketleri bildirim oluşturmaz. Çok uzun mesajlarda Discord sınırına uymak için klasik embed kullanılır; bu durumda @everyone bildirimi mesaj içeriğinden gönderilir.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:28df59b9c2796343365b46d38643eb5e1512f2ff44ddd00b5551bb699b99b319 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d25b64be58bfd839ae5d7e9982e7c087d36f56f28d912215f5b634878fb91bfc -->

## Yönetim komutları

- `/sustur`: Üyeyi 1–40320 dakika susturur; neden isteğe bağlıdır. Hem yetkili hem bot **Üyeleri Zaman Aşımına Uğrat** yetkisine sahip olmalı.
- `/sil`: Kanaldaki son 1–100 mesajı siler; 14 günden eski mesajlar toplu silinmez. **Mesajları Yönet** ve bot için **Mesaj Geçmişini Oku** gerekir.
- `/yavaş-mod`: Kanalın mesaj aralığını saniye cinsinden ayarlar (0 kapatır, en fazla 21600). **Kanalları Yönet** gerekir.
- `/rol-ver` ve `/rol-al`: Üyeye rol verir veya alır. **Rolleri Yönet** gerekir; rol hem yetkilinin hem botun en yüksek rolünden aşağıda olmalı.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:97cf4c1009914c97ca0d482a1c41ad17d32504dd08ca1045ad31559b637c27a4 -->

- `/kullanıcı-bilgi`: Her üye kullanabilir; sonuç kanalda herkese görünür. Üyenin hesap ve sunucuya katılma tarihini gösterir; üye seçilmezse komutu kullanan kişiyi gösterir.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c1a3de512ad9095559675bd7759131a3ce5e2483a09fdadfe653a1cc7dcd067d -->

Yönetim işlemleri için hedef üye, yetkili ve botun rol sıralamasına uygun olmalı. Yönetim işlemlerinin sonuçları komutu kullanan kişiye özel embed olarak gösterilir.

<!-- /coderabbit-ai-generated:v1 -->

## Discloud ile barındırma

<!-- /coderabbit-ai-generated:v1 -->

Discloud'un ücretsiz planı bot barındırmayı destekler; bellek ve otomatik yeniden başlatma gibi plan sınırlamaları vardır. Depodaki discloud.config, komutu kaydedip botu başlatacak şekilde hazırlanmıştır.

1. Kodu GitHub'a yayınlayın ve [Discloud](https://discloud.com/dashboard) hesabı oluşturun.
2. Discloud panelinde GitHub hesabınızı bağlayın, uygulama yükleme menüsünden GitHub'ı seçin ve bu depoyu ve yayınladığınız dalı seçin.
3. Yükleme ekranındaki ortam değişkenlerine DISCORD_TOKEN adını ve bot tokenini girin. GitHub Secrets değeri Discloud'a otomatik aktarılmaz.
4. Yüklemeyi tamamlayın ve Discloud panelinde botun çalıştığını kontrol edin.

Tokeni artık göremiyorsanız Discord Developer Portal'da sıfırlayıp yenisini kullanabilirsiniz; sıfırlama eski tokeni geçersiz kılar. Ücretsiz planda otomatik yeniden başlatma bulunmaz.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7971ed5a8eb90b6837fd8d14806095dd64c02869074be659c6bfbcbd412882be -->

## Lux Technologies destek sistemi

Sunucu yöneticisi, panelin görünmesini istediği kanalda /destek-paneli komutunu çalıştırır. Zorunlu yetkili seçeneği talepleri görecek rolü, isteğe bağlı kategori seçeneği ise talep kanallarının açılacağı Discord kategorisini belirler.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c4812cb1830496e5629b7981f4ba91d3660410b4493ff3139b80cc0e7876f854 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3e6b962d097c6e6d583c4421d8de4b257ce6d8e1f952d0dc19e4151c9bd76871 -->

Botun hedef kategoride Kanalları Yönet, Rolleri Yönet, Kanalı Görüntüle, Mesaj Gönder, Bağlantı Yerleştir ve Mesaj Geçmişini Oku yetkileri gerekir. Yetkili rolü etiketlenebilir olmalı veya botun @everyone etiketleme yetkisi bulunmalıdır. Herkes rolü yetkili rolü olarak seçilemez. Talep kanalı talep sahibi, seçilen yetkili rolü ve bot için açılır; ayrıca eklenen üyeler erişebilir. Discord yöneticileri kanal izinlerini aşabilir.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

Panel, sunucudaki baslik_destek, ticket_soru ve ticket_simgesi adlı özel emojileri kullanır. Bulunamayan emojiler için geçici simgeler kullanılır ve komutu kullanan yöneticiye bilgi verilir. Panelde web sitesi bağlantısı yoktur.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bb12be0f3ce253048a657c77325e6511499e15e45e05f8716152257bd37dda93 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:028f4c1907de5518ec306d918270e8a8645b29537a009ddc530b99fb83b2118c -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4f3f536b5e3e89120fa646a3aa9983958bf763a3e8223ee2bfbf793eedb5aec3 -->

Kullanıcı kategoriyi seçince açılan formda durumunu en az 5 karakterle anlatır. Talep kanalındaki kartta açıklama ve kategori gösterilir, seçilen yetkili rolü etiketlenir. Talebi açan dışında ilk mesajı yazan kişi kartta üstlenen olarak kaydedilir; bot mesajları dikkate alınmaz. Talep sahibi veya yetkili Üyeleri Yönet düğmesiyle üyelerin kanalı görme erişimini değiştirebilir; mesaj gönderme yetkisi sunucudaki diğer izinlerine bağlıdır. Kullanıcının aynı anda bir açık talebi olabilir. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:77c8be0a12de15d736cd45bd0e823f96e590394215bbc002f808bba611130d36 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bfbf17f0846315b481e9fc04db1e56d5550e3f5a85d3d584fd3ffd070548b782 -->

Talep sahibi veya yetkili Bileti Kapat düğmesine basınca kanala silme onayı gönderilir. Talep sahibi veya yetkili Onayla ve Sil düğmesine bastıktan 3 saniye sonra kanal ve mesaj geçmişi silinir.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3c3996768c8f495f71ca970a3aa4ea8841a96c4bd738b0a49de085284c26b39b -->

## Sistem durumu

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f67d947db9b2ec00562b066645990ab176c332adda174f4659a4c1ed7d50d091 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d36c27cca731a22fedac2cf8f3ad86e63e8b66c2a877d66825a605fd9cb1c1b6 -->

Bot açılışta ve çalışırken her 15 dakikada bir, varsayılan 1580929484134289479 kanalına durum kartı gönderir. Kartın başlığında belirtilen loogo emojisi, aktif durumunda belirtilen hareketli active_lux emojisi kullanılır. Önce yalnızca bu botun önceki sistem durumu kartları silinir.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> Botun bu kanalı görüntüleme, mesaj gönderme, mesaj geçmişini okuma ve bağlantı yerleştirme yetkilerine ihtiyacı vardır. SYSTEM_STATUS_CHANNEL_ID ortam değişkeniyle kanal değiştirilebilir.

Normal SIGTERM veya SIGINT kapanışlarında son kart kapanış durumuna çevrilir. Zorla sonlandırma, beklenmedik çökme veya ağ erişimi kaybında kapanış bildirimi gönderilemeyebilir. GitHub Actions çalışması yaklaşık 5 saat 50 dakika sonra biter.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7467b8e8c308f60a1951a8e35046f33678f2f146a87be56a51bd671dc162a724 -->

## Link ve küfür engeli

Sunucuyu Yönet yetkisine sahip bir yönetici `/link-engel durum:Aç` veya `/küfür-engel durum:Aç` komutuyla korumayı etkinleştirir. `durum:Kapat` korumayı devre dışı bırakır. Botun da sunucuda Sunucuyu Yönet yetkisi olmalıdır.

Kurallar Discord AutoMod üzerinde tutulur ve bot kapalıyken de çalışır. Sunucu düzeyinde Mesajları Yönet yetkisi bulunan roller muaftır; muafiyetler rol değişikliklerinde ve bot açıldığında yenilenir. Discord kural başına en fazla 20 muaf role izin verir. Bot kapalıyken yapılan rol değişiklikleri bot açılınca uygulanır.

Link filtresi yaygın URL, alan adı ve IP biçimlerini; küfür filtresi yaygın Türkçe küfürleri ve kısaltmaları kapsar. Her türlü gizlenmiş yazımı yakalayamaz; bazı kısa kısaltmalar normal mesajlarda da engellenebilir. Engellenen mesajlar Discord tarafından gönderilmeden durdurulur.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c0b90075b9b5d5ba40ee7c69babde2da614ef8178d06f39f9867eb689175612f -->

## Blacklist ve kanal kilidi

- `/blacklist kullanıcı:… neden:…` botun işlem anında bulunduğu sunucularda kullanıcıyı yasaklar. Komutu yalnızca 1482698408723611690 ve 1552310470071943290 kimlikli hesaplar, Üyeleri Yasakla yetkileri varsa kullanabilir. Botun da işlem yapacağı sunucuda Üyeleri Yasakla yetkisi ve uygun rol sırası olmalı.
- Kullanıcıya nedenini içeren bir DM, iki yetkiliye de Af Yap düğmeli bir DM gönderilir. Kullanıcı DM kabul etmiyorsa sonuç kartında belirtilir. Af düğmesi yalnızca aynı kayıtla verilmiş yasakları kaldırır. Önceden var olan sunucu yasakları korunur.
- `/lock` mevcut metin kanalında Herkes rolünün mesaj ve konu açma izinlerini kapatır. `/unlock` bu izinler için Herkes rolündeki kanal reddini kaldırır. Yöneticiler ve kanalda açıkça yazma izni verilen roller veya üyeler muaf olabilir. Kullanıcı için Kanalları Yönet, bot için Rolleri Yönet yetkisi gerekir.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3287a7b8a2dcbe40a007ef1b3c3a81fd61fa47a664c3039c14cca3da9fc4c773 -->

## Çekiliş

Mesajları Yönet yetkisi olanlar `/çekiliş` komutunda ödül, süre (ör. `30sn`, `10dk`, `2saat`, `1gün`) ve isteğe bağlı kazanan sayısı seçer. Süre 10 saniye ile 30 gün arasındadır. Üyeler **Katıl** düğmesine basarak bir kez katılabilir; süre dolunca kazananlar rastgele seçilir ve çekiliş kartı güncellenir. `lux_cekilis` emojisi sunucuda bulunursa başlıkta gösterilir.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:92d07dc4f2e704fe56170bf01f3c627a0a530ae708c0c4ad0db1e4fd20cbe98a -->

Bot, çekiliş ve katılım kayıtlarını özel `lux-cekilis-kayit` kanalına embed olarak kaydeder; eski yazı kayıtları da korunarak embedlere dönüştürülür. Bu kanal silinmemeli; sunucu yöneticileri erişebilir. Botun Kanalları Yönet yetkisi ve çekiliş kanalında Kanalı Görüntüle, Mesaj Gönder, Mesaj Geçmişini Oku ve Bağlantı Yerleştir yetkileri gerekir. Kayıt kanalında Bağlantı Yerleştir yetkisi eksikse bot kendi izinlerini günceller; bunun için Rolleri Yönet yetkisi de gerekebilir. Bot kapalıyken süresi dolan çekilişler yeniden başladığında tamamlanır.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:272eebf9851ddfcb51d17adbcba862ac5ff51772cbe218e5b785041b567b9dd0 -->

## Sunucu otomasyonları

Sunucuyu Yönet yetkisi olanlar aşağıdaki komutları kullanabilir:

- `/otorol` ile yeni insan üyelere verilecek rolü seç; rol için ayrıca Rolleri Yönet yetkin olmalı. Güvenlik için yönetim yetkili roller, yönetilen roller ve senin veya botun rolünden yukarıdaki roller seçilemez.
- `/hoşgeldin` ile karşılama kanalını seç.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c21db6b34b8b9ddd8bcd0279f3e6c417e36d809523f11d8064e1f230cf5e6a49 -->

- `/otomatik-cevap ekle`, `sil` ve `liste` ile mesajda geçen ifadelere verilecek cevapları yönet. Bot cevabı düz metin olarak gönderir. En fazla 20 cevap eklenebilir; bot mesajları ve log kanalı yanıtlardan muaf tutulur.

<!-- /coderabbit-ai-generated:v1 -->
- `/sayaç` ile üye sayısı gösterilecek bir ses kanalı seç; kanalın adı değiştirilir ve Discord sınırları nedeniyle en fazla 10 dakikada bir güncellenir. Kapatmak kanal adını geri değiştirmez.
- `/log-kanalı` ile üye giriş ve çıkışları, mesaj silme ve düzenleme, rol verme ve alma, rol ve kanal oluşturma ve silme, takma ad değişikliği ile ban ve ban kaldırma olaylarını gönderilecek kanalı seç. Bot açık değilken olaylar kaydedilmez; eski mesajların içerikleri önbellekte bulunmayabilir.

Botun Sunucuyu Yönet ayarlarını kullanabilmesi için Kanalları Yönet, mesaj ve embed yetkileri; otorol için Rolleri Yönet ve seçilen rolden yukarıda bir rolü olmalı. Ayarlar özel `lux-otomasyon-kayit` kanalında embed olarak tutulur; kanalı veya kayıtlarını silmeyin. Kullanılacak mesaj ve log kanallarında botun ilgili kanalı görüntüleme, mesaj gönderme ve embed yetkileri gerekir.

[Discord Developer Portal](https://discord.com/developers/applications/1581668578329886834/bot) → **Bot** → **Privileged Gateway Intents** bölümünde **Server Members Intent** ve **Message Content Intent** açık olmalı. Ayarları kaydedip botu yeniden başlatın. Bu izinler açılmamışsa mevcut bot komutları temel izinlerle çalışır, ancak ilgili otomasyonlar olayları alamaz. Discord uygulama bayrakları açılmış intentleri başlangıçta belirler.

## Test

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

npm test

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->