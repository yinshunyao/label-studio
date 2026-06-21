import {
  createContext,
  forwardRef,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ApiResponse, WrappedResponse } from "../lib/api-proxy/types";
import { getApiInstance } from "../lib/api-provider/api-instance";
import type { ApiCallOptions, ApiContextType, ErrorHandlerOptions, FormattedError } from "../lib/api-provider/types";

export const ApiContext = createContext<ApiContextType | null>(null);
ApiContext.displayName = "ApiContext";

export const AUTH_EXPIRED_MESSAGE = "登录状态已失效，请重新登录";
const AUTH_ERROR_PATTERNS = [
  /authentication credentials were not provided/i,
  /authentication required/i,
  /not authenticated/i,
  /unauthorized/i,
];

const getRawErrorMessage = (result: ApiResponse): string => {
  const response = "response" in result ? result.response : null;
  return response?.error ?? response?.detail ?? result?.error ?? "发生未知错误";
};

export const isAuthError = (result: ApiResponse): boolean => {
  const status = result.$meta?.status ?? result.status;
  if (status === 401) return true;

  const rawMessage = getRawErrorMessage(result);
  return AUTH_ERROR_PATTERNS.some((pattern) => pattern.test(rawMessage));
};

export const normalizeAuthErrorMessage = (message: string): string => {
  if (AUTH_ERROR_PATTERNS.some((pattern) => pattern.test(message))) {
    return AUTH_EXPIRED_MESSAGE;
  }
  return message;
};

/**
 * Formats an API error response into a user-friendly error object.
 *
 * @param result - The API response containing the error
 * @returns Formatted error object
 */
export const errorFormatter = (result: ApiResponse): FormattedError => {
  const response = "response" in result ? result.response : null;
  const isShutdown = isAuthError(result);

  // 优先使用后端返回的error字段，然后是detail字段，最后是result.error
  const rawErrorMessage = getRawErrorMessage(result);
  const errorMessage = isShutdown ? normalizeAuthErrorMessage(rawErrorMessage) : rawErrorMessage;

  return {
    isShutdown,
    title: result.error ? "运行错误" : "服务器错误",
    message: errorMessage,
    stacktrace: response?.exc_info ?? undefined,
    version: response?.version,
    validation: Object.entries<string[]>(response?.validation_errors ?? {}),
  };
};

interface ApiProviderProps {
  /**
   * Callback to handle non-fatal errors.
   * This is called for errors that should be displayed to the user.
   */
  onError?: (error: FormattedError, response: ApiResponse) => void;

  /**
   * Callback to handle fatal errors that should stop the application.
   * This is called for errors like 401 (unauthorized) or 404 (not found).
   */
  onFatalError?: (error: FormattedError, response: ApiResponse) => void;
}

/**
 * ApiProvider component that provides API functionality to the application.
 * This should wrap the entire application or a major section of it.
 *
 * @example
 * ```tsx
 * <ApiProvider onError={handleError} onFatalError={handleFatalError}>
 *   <App />
 * </ApiProvider>
 * ```
 */
export const ApiProvider = forwardRef<ApiContextType, PropsWithChildren<ApiProviderProps>>(
  ({ children, onError, onFatalError }, ref) => {
    const [error, setError] = useState<ApiResponse | null>(null);
    const api = getApiInstance();

    const resetError = useCallback(() => setError(null), []);

    /**
     * Handles API errors with appropriate user feedback.
     */
    const handleError = useCallback(
      async (response: Response | ApiResponse, options: ErrorHandlerOptions = {}): Promise<boolean> => {
        let result: ApiResponse = response as ApiResponse;

        if (response instanceof Response) {
          result = await api.generateError(response);
        }

        const errorDetails = errorFormatter(result);
        const { showGlobalError = true, customHandler } = options;

        if (!showGlobalError) {
          return errorDetails.isShutdown;
        }

        if (customHandler) {
          customHandler(errorDetails, result);
        } else if (onError) {
          onError(errorDetails, result);
        }

        if (errorDetails.isShutdown && onFatalError) {
          onFatalError(errorDetails, result);
        }

        return errorDetails.isShutdown;
      },
      [api, onError, onFatalError],
    );

    /**
     * Calls an API method with the given options.
     * Handles errors automatically unless suppressError is true.
     */
    const callApi = useCallback(
      async <T,>(method: string, options: ApiCallOptions = {}): Promise<WrappedResponse<T> | null> => {
        const { params = {}, errorFilter, suppressError, ...rest } = options;

        setError(null);

        const result = await api.invoke<T>(method, params, rest);

        if (result?.error) {
          const shouldShowGlobalError = !errorFilter || errorFilter(result) === false;

          if (suppressError !== true) {
            setError(result);
          }

          if (shouldShowGlobalError && suppressError !== true) {
            await handleError(result, {
              showGlobalError: true,
            });
            return null;
          }
        }

        return result;
      },
      [api, handleError],
    );

    const contextValue: ApiContextType = useMemo(
      () => ({
        api,
        callApi,
        handleError,
        resetError,
        error,
        showGlobalError: true,
        errorFormatter,
        isValidMethod(name: string) {
          return api.isValidMethod(name);
        },
      }),
      [api, callApi, handleError, resetError, error],
    );

    useEffect(() => {
      if (ref && !(ref instanceof Function)) {
        ref.current = contextValue;
      }
    }, [ref, contextValue]);

    return <ApiContext.Provider value={contextValue}>{children}</ApiContext.Provider>;
  },
);

ApiProvider.displayName = "ApiProvider";

/**
 * Hook to access the API context.
 * Must be used within an ApiProvider.
 *
 * @returns The API context
 * @throws {Error} If used outside of an ApiProvider
 *
 * @example
 * ```tsx
 * const { callApi } = useAPI();
 * const result = await callApi('getUser', { params: { id: 1 } });
 * ```
 */
export const useAPI = (): ApiContextType => {
  const context = useContext(ApiContext);
  if (!context) {
    throw new Error("useAPI must be used within an ApiProvider");
  }
  return context;
};
