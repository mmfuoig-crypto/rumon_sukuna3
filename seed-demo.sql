INSERT OR IGNORE INTO developers(id,name,password_hash,role) VALUES
('999999','المطور الأساسي','pbkdf2_sha256$210000$4a2a7552c634bf1305b6765fff94e067$1690ab72b3e2eb03a54b86e053bdc2c214bfb080e055f00e4a82706779c151fd','primary'),
('222222','مطور تجريبي 1','pbkdf2_sha256$210000$f929cf2c72a180dd009d6d01dca0faa1$82041e0158907fc4231e84b5150253008be9144158832eebdf07d5adfb9a612b','developer'),
('666666','مطور تجريبي 2','pbkdf2_sha256$210000$5614c80b4b66e5e48624d8b9e313cdc0$4cf7b98478d932ba0b684f1d573f1c714ef303d2fe16818d60ad2aaad0547f18','developer'),
('333333','مطور تجريبي 3','pbkdf2_sha256$210000$fee315bfa12139a10f538c636fb4fb21$d4c60bb5adcd4026e4584cace27c93b6dce5caec4bc782bcf11bc9858bd199fb','developer');

INSERT INTO products(game,category,name,price,currency,enabled,sort_order) VALUES
('freefire','gems','50 جوهرة',35,'EGP',1,0),
('freefire','gems','100 جوهرة',65,'EGP',1,1),
('freefire','gems','200 جوهرة',120,'EGP',1,2),
('freefire','gems','300 جوهرة',165,'EGP',1,3),
('freefire','gems','500 جوهرة',270,'EGP',1,4),
('freefire','gems','1000 جوهرة',550,'EGP',1,5),
('freefire','gems','2200 جوهرة',1100,'EGP',1,6),
('freefire','memberships','عضوية أسبوعية مخفّضة',30,'EGP',1,7),
('freefire','memberships','عضوية أسبوعية',80,'EGP',1,8),
('freefire','memberships','عضوية شهرية',600,'EGP',1,9),
('freefire','account','تغيير ID',50,'EGP',1,10),
('freefire','account','تغيير اللعبة',50,'EGP',1,11),
('freefire','account','خدمات الحساب',50,'EGP',1,12),
('freefire','upgrade','حزمة ترقية - يحدد المطور تفاصيلها',1,'EGP',1,13);
