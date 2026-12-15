#import "PocketDatabaseModule.h"
#import "NativeReply.h"
#import <sqlite3.h>

static sqlite3 *gDatabase = NULL;

/** Serial queue: one connection, no concurrent access, never on the JS thread. */
static dispatch_queue_t PocketDatabaseQueue(void) {
  static dispatch_queue_t queue;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    queue = dispatch_queue_create("com.pockethitapi.database", DISPATCH_QUEUE_SERIAL);
  });
  return queue;
}

static NSString *PocketDatabasePath(void) {
  NSURL *dir = [[NSFileManager defaultManager] URLsForDirectory:NSApplicationSupportDirectory
                                                      inDomains:NSUserDomainMask].firstObject;
  [[NSFileManager defaultManager] createDirectoryAtURL:dir
                           withIntermediateDirectories:YES
                                            attributes:nil
                                                 error:nil];
  return [dir URLByAppendingPathComponent:@"pockethitapi.db"].path;
}

static NSString *LastError(void) {
  return [NSString stringWithUTF8String:sqlite3_errmsg(gDatabase)];
}

static NSString *_Nullable OpenDatabase(void) {
  if (gDatabase) return nil;
  NSString *path = PocketDatabasePath();
  if (sqlite3_open_v2(path.UTF8String, &gDatabase,
                      SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FILEPROTECTION_COMPLETEUNLESSOPEN,
                      NULL) != SQLITE_OK) {
    NSString *message = LastError();
    sqlite3_close(gDatabase);
    gDatabase = NULL;
    return message;
  }
  // Keep the database out of iCloud backups.
  [[NSURL fileURLWithPath:path] setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nil];
  sqlite3_exec(gDatabase, "PRAGMA foreign_keys = ON", NULL, NULL, NULL);
  return nil;
}

static NSString *_Nullable Bind(sqlite3_stmt *statement, NSArray *params) {
  for (NSUInteger i = 0; i < params.count; i++) {
    int index = (int)i + 1;
    id value = params[i];
    int rc;
    if (value == [NSNull null]) {
      rc = sqlite3_bind_null(statement, index);
    } else if ([value isKindOfClass:[NSNumber class]]) {
      NSNumber *number = value;
      if (CFNumberIsFloatType((CFNumberRef)number) && number.doubleValue != floor(number.doubleValue)) {
        rc = sqlite3_bind_double(statement, index, number.doubleValue);
      } else {
        rc = sqlite3_bind_int64(statement, index, number.longLongValue);
      }
    } else {
      NSString *text = [value description];
      rc = sqlite3_bind_text(statement, index, text.UTF8String, -1, SQLITE_TRANSIENT);
    }
    if (rc != SQLITE_OK) return LastError();
  }
  return nil;
}

static id ColumnValue(sqlite3_stmt *statement, int column) {
  switch (sqlite3_column_type(statement, column)) {
    case SQLITE_NULL:
      return [NSNull null];
    case SQLITE_INTEGER:
      return @(sqlite3_column_int64(statement, column));
    case SQLITE_FLOAT:
      return @(sqlite3_column_double(statement, column));
    case SQLITE_BLOB: {
      NSData *data = [NSData dataWithBytes:sqlite3_column_blob(statement, column)
                                    length:sqlite3_column_bytes(statement, column)];
      return [data base64EncodedStringWithOptions:0];
    }
    default:
      return [NSString stringWithUTF8String:(const char *)sqlite3_column_text(statement, column)] ?: @"";
  }
}

/** Runs one statement with bound parameters. Returns {rows} or {changes}. */
static NSDictionary *_Nullable Run(NSString *sql, NSArray *params, NSString **error) {
  sqlite3_stmt *statement = NULL;
  if (sqlite3_prepare_v2(gDatabase, sql.UTF8String, -1, &statement, NULL) != SQLITE_OK) {
    *error = LastError();
    return nil;
  }
  NSString *bindError = Bind(statement, params);
  if (bindError) {
    sqlite3_finalize(statement);
    *error = bindError;
    return nil;
  }
  int columns = sqlite3_column_count(statement);
  NSMutableArray *rows = [NSMutableArray array];
  int rc;
  while ((rc = sqlite3_step(statement)) == SQLITE_ROW) {
    NSMutableDictionary *row = [NSMutableDictionary dictionaryWithCapacity:columns];
    for (int c = 0; c < columns; c++) {
      row[[NSString stringWithUTF8String:sqlite3_column_name(statement, c)]] = ColumnValue(statement, c);
    }
    [rows addObject:row];
  }
  if (rc != SQLITE_DONE) {
    *error = LastError();
    sqlite3_finalize(statement);
    return nil;
  }
  sqlite3_finalize(statement);
  return columns > 0 ? @{@"rows" : rows} : @{@"changes" : @(sqlite3_changes(gDatabase))};
}

static id _Nullable ParseJSON(NSString *json) {
  NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
  return data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
}

@implementation PocketDatabaseModule

+ (NSString *)name {
  return @"PocketDatabase";
}

+ (NSDictionary<NSString *, NSString *> *)methodLookup {
  return @{
    @"execute" : NSStringFromSelector(@selector(execute:paramsJson:callback:)),
    @"executeBatch" : NSStringFromSelector(@selector(executeBatch:callback:)),
    @"deleteDatabase" : NSStringFromSelector(@selector(deleteDatabase:)),
  };
}

- (void)execute:(NSString *)sql paramsJson:(NSString *)paramsJson callback:(PocketJSONCallback)callback {
  dispatch_async(PocketDatabaseQueue(), ^{
    NSString *openError = OpenDatabase();
    if (openError) return callback(PocketReplyError(openError));
    NSArray *params = ParseJSON(paramsJson);
    if (![params isKindOfClass:[NSArray class]]) return callback(PocketReplyError(@"Invalid parameters"));
    NSString *error = nil;
    NSDictionary *result = Run(sql, params, &error);
    callback(result ? PocketReplyJSON(result) : PocketReplyError(error));
  });
}

- (void)executeBatch:(NSString *)statementsJson callback:(PocketJSONCallback)callback {
  dispatch_async(PocketDatabaseQueue(), ^{
    NSString *openError = OpenDatabase();
    if (openError) return callback(PocketReplyError(openError));
    NSArray *statements = ParseJSON(statementsJson);
    if (![statements isKindOfClass:[NSArray class]]) return callback(PocketReplyError(@"Invalid batch"));

    sqlite3_exec(gDatabase, "BEGIN IMMEDIATE", NULL, NULL, NULL);
    for (NSDictionary *statement in statements) {
      NSString *error = nil;
      NSArray *params = [statement[@"params"] isKindOfClass:[NSArray class]] ? statement[@"params"] : @[];
      if (!Run(statement[@"sql"], params, &error)) {
        sqlite3_exec(gDatabase, "ROLLBACK", NULL, NULL, NULL);
        return callback(PocketReplyError(error));
      }
    }
    if (sqlite3_exec(gDatabase, "COMMIT", NULL, NULL, NULL) != SQLITE_OK) {
      NSString *error = LastError();
      sqlite3_exec(gDatabase, "ROLLBACK", NULL, NULL, NULL);
      return callback(PocketReplyError(error));
    }
    callback(PocketReplyJSON(@{}));
  });
}

- (void)deleteDatabase:(PocketJSONCallback)callback {
  dispatch_async(PocketDatabaseQueue(), ^{
    if (gDatabase) {
      sqlite3_close(gDatabase);
      gDatabase = NULL;
    }
    NSString *path = PocketDatabasePath();
    for (NSString *suffix in @[ @"", @"-wal", @"-shm", @"-journal" ]) {
      [[NSFileManager defaultManager] removeItemAtPath:[path stringByAppendingString:suffix] error:nil];
    }
    callback(PocketReplyJSON(@{}));
  });
}

@end
