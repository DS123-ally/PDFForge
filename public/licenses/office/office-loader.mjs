// These two functions are inserted into the pinned Emscripten loader. Their
// free variables are the enclosing binding's types and runtime functions.
/* global argTypes, isClassMethodFunc, needsDestructorStack, cppTargetFunc,
  cppInvokerFunc, humanName, minArgs, expectedArgCount, checkArgCount,
  throwBindingError, runDestructors, returns, kind, types, retType, emval_returnValue */
import { createHash } from "node:crypto";

export function prepareOfficeAdapter(source) {
  const start = "importScripts(e)";
  if (
    createHash("sha256").update(source).digest("hex") !==
      "9401aff2213772d7114fe417e3f34eb359905ae3a4e94a735644d926d593e276" ||
    !source.includes(start)
  )
    throw new Error("Review the updated Office worker before packaging it.");
  return source.replace(
    start,
    "self.configureOfficeModule(self.Module)," + start,
  );
}

function invokeBinding(...values) {
  checkArgCount(
    values.length,
    minArgs,
    expectedArgCount,
    humanName,
    throwBindingError,
  );
  const destructors = needsDestructorStack ? [] : null;
  const args = [cppTargetFunc];
  if (isClassMethodFunc) args.push(argTypes[1].toWireType(destructors, this));
  for (let i = 2; i < argTypes.length; i++) {
    args.push(argTypes[i].toWireType(destructors, values[i - 2]));
  }
  const result = cppInvokerFunc(...args);
  if (destructors) {
    runDestructors(destructors);
  } else {
    const start = isClassMethodFunc ? 1 : 2;
    for (let i = start; i < argTypes.length; i++) {
      const destroy = argTypes[i].destructorFunction;
      if (destroy) destroy(args[1 + i - start]);
    }
  }
  if (returns) return argTypes[0].fromWireType(result);
}

function invokeJsMethod(obj, func, destructorsRef, ptr) {
  const values = [];
  for (const type of types) {
    values.push(type.readValueFromPointer(ptr));
    ptr += type.argPackAdvance;
  }
  const value =
    kind === 1
      ? Reflect.construct(func, values)
      : kind === 0
        ? Reflect.apply(func, obj, values)
        : func.call(...values);
  if (!retType.isVoid) return emval_returnValue(retType, destructorsRef, value);
}

export function prepareOfficeLoader(source) {
  const hash = createHash("sha256").update(source).digest("hex");
  if (
    hash !== "b67acadcb30171e6ec018754fcbe5b527443a3ef1c84f352e29aecff6d210e43"
  )
    throw new Error(
      "Review the updated Office loader before packaging its CSP-safe bindings.",
    );
  const result = source
    // Run the LibreOfficeKit event loop on this worker. A separate native UI
    // thread can wait on the synchronous caller during headless initialization.
    .replace(
      'ENV.SAL_LOG="+WARN"',
      'ENV.SAL_LOG="+WARN";ENV.SAL_LOK_OPTIONS="unipoll"',
    )
    // Synchronous PDF export can block the worker that starts new pthreads.
    // Reserve its threads before opening a file and bound parallel document work.
    .replace("var pthreadPoolSize=4", "var pthreadPoolSize=10")
    .replace(
      'navigator["hardwareConcurrency"]',
      "Math.min(2,navigator.hardwareConcurrency || 1)",
    )
    .replace(
      /var closureArgs=\[humanName,[\s\S]*?(?=return createNamedFunction\(humanName,invokerFn\))/,
      () => `var invokerFn=${invokeBinding};`,
    )
    .replace(
      /argCount--;var functionBody=[\s\S]*?(?=var functionName=`methodCaller)/,
      () => `var invokerFunction=${invokeJsMethod};`,
    );
  if (
    result.includes("newFunc(Function,") ||
    !result.includes('ENV.SAL_LOK_OPTIONS="unipoll"') ||
    !result.includes("var pthreadPoolSize=10") ||
    !result.includes("Math.min(2,navigator.hardwareConcurrency") ||
    !result.includes("var invokerFn=function invokeBinding") ||
    !result.includes("var invokerFunction=function invokeJsMethod")
  )
    throw new Error(
      "The Office loader contains an unexpected dynamic binding.",
    );
  return result;
}
