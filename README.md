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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c16b6f2c1983289d54ac13954f0a0d228643c2cae0cdc9a0c2b55d2685799758 -->

## Aktif komutlar

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9d5b80f6b611ea624c332545bf63ace3007b61be943ac6a83c8c1ce2b6a10857 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0fe500767e43672c32c5c22e0701f186b996d0f684ef96767f767946241eb240 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:741c56c771a7c42f10138d5770b0454bc40c04e5b7fdc3c486bd7a564447e054 -->

`/duyuru`, `/destek-paneli`, `/çekiliş`, `/lock` ve `/hosgeldin-kur` kullanılabilir.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b9c65a75c1da1b65a1a3e61ebd8beb6b3d2ad065744b298587a132af236cefd9 -->

Bot, sunucuda `sa`, `selam`, `selamün aleyküm` veya `selamun aleykum` mesajına `as` yanıtı verir.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ac8e05751a299ca8272b8be637bdd535493267899c5ffe5fa0bd1bd613c9249e -->

`/notications-panel` ile her üye kendi OwO hatırlatmasını açıp kapatabilir; ping ve mesajı yanıtlama seçenekleri kişiseldir. `owo hunt`, `owo h`, `owo battle`, `owo b` ve aynı `uwu` biçimlerinden 10 saniye sonra kanala hatırlatma gönderilir. Botun kanalda mesaj gönderebilmesi gerekir.

Yöneticiler `/notications-mesaj` komutunda Hunt veya Battle seçip mesajı değiştirebilir. Mesajda bir kez `{user}` yer almalı; `{emoji}` rastgele bir Unicode emoji eklemek için isteğe bağlıdır. Mesaj alanı boş bırakılırsa seçilen tür varsayılana döner. Kişi ping ayarını kapattıysa `{user}` bildirim oluşturmaz.

Ayarlar, botun Kanalları Yönet izniyle oluşturduğu ve yöneticilerin görebileceği `lux-owo-bildirim-kayit` kanalında saklanır. Bot yeniden başladığında ayarlar korunur; bekleyen 10 saniyelik bildirimler yeniden başlatmada kaybolur. Selam yanıtı ve OwO hatırlatması için Discord Developer Portal’da **Message Content Intent** açık olmalıdır.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a760b57be38c732c6c55a86c507cf3cb666e7e31933aa1c0ea3439482eefa97f -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:fb829444c6f2e78101becb269ae1b5385efd8787fb0b1af68dee99ada38c2569 -->

`/hosgeldin-kur kanal:#kanal` yeni üyeler için hoş geldin kanalını ayarlar. Botun Kanalları Yönet yetkisi, seçilen kanalda görüntüleme, mesaj gönderme ve bağlantı yerleştirme izni gerekir. [Discord Developer Portal](https://discord.com/developers/applications/1581668578329886834/bot) üzerinden **Server Members Intent** açılmalı ve bot yeniden başlatılmalıdır. Ayar, yöneticilerin görebileceği `lux-hosgeldin-ayar` adlı özel kanalda saklanır. `ayick` ve `mutlu_meis` emojileri bulunamazsa 🧸 ve 😊 kullanılır.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4ee6bdb91b4dfe6465f6322124198f402419b87d563ea818063b0b1f49d2abf5 -->

GitHub Actions çalıştırması beş işte toplam 24 saatlik bot çalışma süresi hedefler. İşler arasında yeniden başlama ve kuyruk beklemesi nedeniyle bot kısa süre kapalı kalabilir; süre ve kesintisiz çalışma garanti edilmez.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

`/lock` bulunduğunuz metin veya duyuru kanalında yazmayı ve başlıklara mesaj göndermeyi yönetimle sınırlar. Komutu `♡ administrator` (Kanalları Yönet ve Rolleri Yönet izinleriyle) ve Discord yöneticileri kullanabilir. Botun da bu iki izne ihtiyacı vardır. Kilit kanalın görünürlüğünü değiştirmez. `.meisfur` yeniden çalıştırıldığında kurulum kapsamındaki kanalların izinleri sıfırlanır.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:97cf4c1009914c97ca0d482a1c41ad17d32504dd08ca1045ad31559b637c27a4 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6f99d5c586cdd240d915b46fa2f091fc58b7975342235d9f3498b1516cba1280 -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c1a3de512ad9095559675bd7759131a3ce5e2483a09fdadfe653a1cc7dcd067d -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ee829762544d83117371795c25da73f4f72537d7072b241458cb09a4b75427e5 -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1c664194a05cacc018e465e521b4334479156fdee0428656f2c38734a4a92b1a -->

## Meisfur sunucu kurulumu

Yalnızca `1552310470071943290` kimlikli kullanıcı sunucuda `.meisfur` yazarak rolleri, kategorileri ve kanalları kurabilir. Botun **Yönetici (Administrator)** yetkisi olmalı ve bot rolü düzenlenecek rollerin üzerinde bulunmalıdır. [Discord Developer Portal](https://discord.com/developers/applications/1581668578329886834/bot) → **Bot** → **Message Content Intent** açık olmalıdır; ayarı değiştirdikten sonra botu yeniden başlatın.

`♡ Dost` ve `♡ vip` sohbet kanallarında yavaş modu atlayabilir ve fotoğraf gönderebilir. Mevcut `♡ special` rolü varsa üyeleri korunarak `♡ Dost` olarak yeniden adlandırılır; ikisi de varsa işlem güvenlik için durur. Aynı adlı farklı kanal veya rol çakışmalarında işlem durur; mevcut kanal ve roller silinmez.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9a54e0fb16bbc40d3bb2a2ef7b96a99d1f22fe63194fffc2bd998a3dfaae54ad -->

OUR SPACE ve STAFF kanalları kendi kategori izinlerine eşitlenir. STAFF kanalları owner, co-owner, administrator, moderator ve helper rollerine açıktır. Discord'un Administrator yetkisi ve sunucu sahipliği tüm kanal kısıtlamalarını aşar. Tamamlanma kartı oluşturulanları, uygulanan izinleri ve hataları gösterir. Kısmi başarısızlıkta hata giderildikten sonra komut tekrar çalıştırılabilir.

<!-- /coderabbit-ai-generated:v1 -->

## Discloud ile barındırma

<!-- /coderabbit-ai-generated:v1 -->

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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8cb4a83da6b3b3dae6db5b7bcbd2170ab7dc814c09f2b289330f916d1996474a -->

Sunucu yöneticisi, panelin görünmesini istediği kanalda /destek-paneli komutunu çalıştırır. Zorunlu yetkili seçeneği talepleri görecek rolü, isteğe bağlı kategori seçeneği ise talep kanallarının açılacağı Discord kategorisini belirler.

**Genel Sorular** ve **Öneri / Talep** seçilen yetkili rolüne gider. **Meisfur’a Ulaş** için `meisfur` alanında `♡ meisfur` rolünü seçerseniz bu taleplerde yetkili rolünün yerine o rol etiketlenir ve kanala erişir. Alan boşsa destek ekibi ilgilenir. Yeni menüyü göstermek için paneli yeniden gönderin.

<!-- /coderabbit-ai-generated:v1 -->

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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8915ee1a5400b0adcaeb0a1bf3805778a6a79d98b7ee88eccf3f2ab8a3e09df0 -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f67d947db9b2ec00562b066645990ab176c332adda174f4659a4c1ed7d50d091 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d36c27cca731a22fedac2cf8f3ad86e63e8b66c2a877d66825a605fd9cb1c1b6 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c8a746c3a2fbedad6944f1d35bee2907fc264d61425ad3b69781645a20ed753b -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 --> <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9b0c4bdc5738a5b5292677c15f7add50b05c7e5f9fdbc2a9488ee284dd9c4b86 -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7467b8e8c308f60a1951a8e35046f33678f2f146a87be56a51bd671dc162a724 -->

## Link ve küfür engeli

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6e7eaec359164a863ac89925d10b46d256caec6d528e6a9d50113fc0a8a36369 -->

Bot sunucuya katılınca ve bot açıldığında link ve küfür engellerini otomatik kurar ve etkinleştirir. Botun sunucuda Sunucuyu Yönet yetkisi olmalı; Discord AutoMod kural sınırında yer bulunmalıdır.

<!-- /coderabbit-ai-generated:v1 -->

Kurallar Discord AutoMod üzerinde tutulur ve bot kapalıyken de çalışır. Sunucu düzeyinde Mesajları Yönet yetkisi bulunan roller muaftır; muafiyetler rol değişikliklerinde ve bot açıldığında yenilenir. Discord kural başına en fazla 20 muaf role izin verir. Bot kapalıyken yapılan rol değişiklikleri bot açılınca uygulanır.

Link filtresi yaygın URL, alan adı ve IP biçimlerini; küfür filtresi yaygın Türkçe küfürleri ve kısaltmaları kapsar. Her türlü gizlenmiş yazımı yakalayamaz; bazı kısa kısaltmalar normal mesajlarda da engellenebilir. Engellenen mesajlar Discord tarafından gönderilmeden durdurulur.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c0b90075b9b5d5ba40ee7c69babde2da614ef8178d06f39f9867eb689175612f -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6b8756cbf9fb702ade28628fe7ba574b13b354a6cdaaecc119f2620439e95d06 -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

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

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:806671976c23c62f027754bf105738ccf48eb9ba708089c5f2d519a32f48e60a -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c21db6b34b8b9ddd8bcd0279f3e6c417e36d809523f11d8064e1f230cf5e6a49 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:77738505dc70cc2ee99fd5119a9814105dfd00a97c3c5f749a38ae429950ed89 -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5298b8f2048c1164813da677a603ab3351d1ad7e90b268cf015f213c64a96c3d -->

<!-- Kaldırılan özellik. -->

<!-- /coderabbit-ai-generated:v1 -->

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