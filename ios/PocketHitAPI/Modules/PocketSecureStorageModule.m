#import "PocketSecureStorageModule.h"
#import "NativeReply.h"
#import <Security/Security.h>

static NSString *const kService = @"com.pockethitapi.secrets";

static NSMutableDictionary *BaseQuery(NSString *_Nullable key) {
  NSMutableDictionary *query = [@{
    (__bridge id)kSecClass : (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrService : kService,
  } mutableCopy];
  if (key) query[(__bridge id)kSecAttrAccount] = key;
  return query;
}

static NSString *StatusMessage(OSStatus status) {
  return [NSString stringWithFormat:@"Keychain error %d", (int)status];
}

@implementation PocketSecureStorageModule

+ (NSString *)name {
  return @"PocketSecureStorage";
}

+ (NSDictionary<NSString *, NSString *> *)methodLookup {
  return @{
    @"setItem" : NSStringFromSelector(@selector(setItem:value:callback:)),
    @"getItem" : NSStringFromSelector(@selector(getItem:callback:)),
    @"removeItem" : NSStringFromSelector(@selector(removeItem:callback:)),
    @"clear" : NSStringFromSelector(@selector(clear:)),
  };
}

- (void)setItem:(NSString *)key value:(NSString *)value callback:(PocketJSONCallback)callback {
  NSData *data = [value dataUsingEncoding:NSUTF8StringEncoding];
  NSDictionary *attributes = @{
    (__bridge id)kSecValueData : data,
    // Only readable on this device while it is unlocked; excluded from backups.
    (__bridge id)kSecAttrAccessible : (__bridge id)kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
  };
  OSStatus status = SecItemUpdate((__bridge CFDictionaryRef)BaseQuery(key), (__bridge CFDictionaryRef)attributes);
  if (status == errSecItemNotFound) {
    NSMutableDictionary *item = BaseQuery(key);
    [item addEntriesFromDictionary:attributes];
    status = SecItemAdd((__bridge CFDictionaryRef)item, NULL);
  }
  callback(status == errSecSuccess ? PocketReplyValue(nil) : PocketReplyError(StatusMessage(status)));
}

- (void)getItem:(NSString *)key callback:(PocketJSONCallback)callback {
  NSMutableDictionary *query = BaseQuery(key);
  query[(__bridge id)kSecReturnData] = @YES;
  query[(__bridge id)kSecMatchLimit] = (__bridge id)kSecMatchLimitOne;
  CFTypeRef result = NULL;
  OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
  if (status == errSecItemNotFound) return callback(PocketReplyValue(nil));
  if (status != errSecSuccess) return callback(PocketReplyError(StatusMessage(status)));
  NSData *data = (__bridge_transfer NSData *)result;
  callback(PocketReplyValue([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]));
}

- (void)removeItem:(NSString *)key callback:(PocketJSONCallback)callback {
  OSStatus status = SecItemDelete((__bridge CFDictionaryRef)BaseQuery(key));
  BOOL ok = status == errSecSuccess || status == errSecItemNotFound;
  callback(ok ? PocketReplyValue(nil) : PocketReplyError(StatusMessage(status)));
}

- (void)clear:(PocketJSONCallback)callback {
  OSStatus status = SecItemDelete((__bridge CFDictionaryRef)BaseQuery(nil));
  BOOL ok = status == errSecSuccess || status == errSecItemNotFound;
  callback(ok ? PocketReplyValue(nil) : PocketReplyError(StatusMessage(status)));
}

@end
